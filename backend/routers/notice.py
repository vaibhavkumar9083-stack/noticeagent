import asyncio
import base64
import hashlib
import json
import logging
import os
import re
import tempfile
import uuid
from collections import defaultdict
from datetime import datetime, timezone

import requests
from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from emergentintegrations.llm.chat import FileContentWithMimeType, LlmChat, UserMessage

from lib.dates import today_iso
from lib.db import db
from lib.fal_client import run_media_generation
from models.notice import (
    Analysis, AskRequest, AskResponse, ChatMessage, Clash, Deadline, NoticeDetail, NoticeSummary, PlanState, Task,
    TtsRequest, TtsResponse,
)

router = APIRouter()
logger = logging.getLogger(__name__)

MODEL = ("gemini", "gemini-3.5-flash")
TTS_ENDPOINT = "elevenlabs/tts/eleven-v4"
TTS_VOICE = "Rachel"
MAX_FILE_BYTES = 15 * 1024 * 1024
MAX_TOTAL_BYTES = 30 * 1024 * 1024
MAX_FILES = 10
MAX_TEXT_CHARS = 30000
NM = "Not mentioned"
LIVE = {"analysis": {"$exists": True}, "deleted_at": None}  # saved, not soft-deleted

FILE_TYPES = {
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/png": ".png",
    "application/pdf": ".pdf",
    "text/plain": ".txt",
}
EXT_TYPES = {".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".pdf": "application/pdf", ".txt": "text/plain"}

ANALYSE_PROMPT = """You are NoticeAgent. You read official notices (school, college, office, government) written in Hindi, English or mixed Hindi-English, including scanned or photographed pages.

STRICT RULES:
- Use ONLY information written in the notice. Never invent, guess or assume dates, times, venues, names, amounts or rules.
- Any field the notice does not state must be the exact string "Not mentioned" (for date/time use null).
- If something is vague (e.g. "venue will be announced later", "soon", "as usual", illegible text), add it to unclear_points.
- Today's date is {today}. Use it only to resolve a year that the notice leaves implicit; if it cannot be resolved, use null and add an unclear point.
- All output text must be in English, except original_text.

Return ONLY a JSON object (no markdown) with exactly these keys:
{{
  "title": "short English title of the notice",
  "detected_language": "Hindi | English | Mixed (Hindi + English)",
  "original_text": "faithful transcription of the notice in its original language/script",
  "translation": "complete English translation of the whole notice, paragraph by paragraph",
  "summary": "2-4 sentence plain English summary",
  "deadlines": [{{"title": "...", "date": "YYYY-MM-DD or null", "time": "HH:MM (24h) or null", "venue": "... or Not mentioned", "details": "... or Not mentioned"}}],
  "rules": ["each rule, instruction, requirement or penalty, one per item"],
  "unclear_points": ["each missing, vague or ambiguous detail, one per item"],
  "tasks": [{{"title": "action the reader must take", "date": "YYYY-MM-DD or null", "time": "HH:MM or null", "notes": "short note from the notice or empty"}}]
}}
Include every dated event, last date, exam, meeting or submission in deadlines. Use empty lists when nothing applies.
"""

ASK_PROMPT = """You answer questions about ONE notice. Answer ONLY using the notice below (original text and its English translation).
If the answer is not in the notice, reply exactly: "Not mentioned in the notice."
Never guess or add outside knowledge. Answer in short, clear English (1-4 sentences).

NOTICE (original):
{original}

NOTICE (English translation):
{translation}
"""


def _key() -> str:
    key = os.environ.get("EMERGENT_LLM_KEY")
    if not key:
        raise HTTPException(503, "AI is not configured on the server yet. Please try again later.")
    return key


def _ai_error(e: Exception) -> HTTPException:
    logger.exception("AI call failed: %s", type(e).__name__)
    msg = str(e).lower()
    if "budget" in msg or "402" in msg or "credit" in msg:
        return HTTPException(402, "The AI balance is used up. Please top up the Universal Key balance and try again.")
    if "429" in msg or "concurrency" in msg or "rate" in msg:
        return HTTPException(429, "The AI is busy with another request. Please wait a few seconds and try again.")
    return HTTPException(502, "The AI could not process this notice right now. Please try again.")


def _parse_json(raw: str) -> dict:
    text = raw.strip()
    text = re.sub(r"^```(?:json)?\s*|\s*```$", "", text)
    start, end = text.find("{"), text.rfind("}")
    if start == -1 or end == -1:
        raise ValueError("no json object")
    return json.loads(text[start:end + 1])


def _clean_date(v) -> str | None:
    if isinstance(v, str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}", v.strip()):
        return v.strip()
    return None


def _clean_time(v) -> str | None:
    if isinstance(v, str) and re.fullmatch(r"\d{1,2}:\d{2}", v.strip()):
        h, m = v.strip().split(":")
        return f"{int(h):02d}:{m}"
    return None


def _text(v, default: str = NM) -> str:
    return v.strip() if isinstance(v, str) and v.strip() else default


def _sort_key(item) -> tuple:
    return (item.date is None, item.date or "", item.time or "99:99")


def _find_clashes(deadlines: list[Deadline]) -> list[Clash]:
    by_date: dict[str, list[Deadline]] = defaultdict(list)
    for d in deadlines:
        if d.date:
            by_date[d.date].append(d)
    clashes: list[Clash] = []
    for date, items in sorted(by_date.items()):
        if len(items) < 2:
            continue
        times = {i.time for i in items if i.time}
        same_time = len(items) == len([i for i in items if i.time]) and len(times) == 1
        clashes.append(Clash(
            date=date,
            time=next(iter(times)) if same_time else None,
            items=[f"{i.title}" + (f" ({i.time})" if i.time else "") for i in items],
            note=("Same date and same time" if same_time else f"{len(items)} items on the same date"),
        ))
    return clashes


def _build_analysis(notice_id: str, data: dict) -> Analysis:
    deadlines = [
        Deadline(
            title=_text(d.get("title"), "Untitled item"),
            date=_clean_date(d.get("date")),
            time=_clean_time(d.get("time")),
            venue=_text(d.get("venue")),
            details=_text(d.get("details")),
        )
        for d in data.get("deadlines") or [] if isinstance(d, dict)
    ]
    deadlines.sort(key=_sort_key)
    tasks = [
        Task(
            id=str(uuid.uuid4()),
            title=_text(t.get("title"), "Untitled task"),
            date=_clean_date(t.get("date")),
            time=_clean_time(t.get("time")),
            notes=_text(t.get("notes"), ""),
        )
        for t in data.get("tasks") or [] if isinstance(t, dict)
    ]
    tasks.sort(key=_sort_key)
    return Analysis(
        notice_id=notice_id,
        title=_text(data.get("title"), "Notice"),
        detected_language=_text(data.get("detected_language")),
        original_text=_text(data.get("original_text")),
        translation=_text(data.get("translation")),
        summary=_text(data.get("summary")),
        deadlines=deadlines,
        rules=[r.strip() for r in data.get("rules") or [] if isinstance(r, str) and r.strip()],
        clashes=_find_clashes(deadlines),
        unclear_points=[u.strip() for u in data.get("unclear_points") or [] if isinstance(u, str) and u.strip()],
        tasks=tasks,
    )


@router.post("/analyse", response_model=Analysis)
async def analyse(text: str = Form(""), files: list[UploadFile] | None = File(None)):
    text = (text or "").strip()
    files = [f for f in (files or []) if f is not None]
    if not text and not files:
        raise HTTPException(400, "Please paste the notice text or upload a photo, PDF or text file.")
    if len(text) > MAX_TEXT_CHARS:
        raise HTTPException(400, f"The text is too long (max {MAX_TEXT_CHARS} characters).")
    if len(files) > MAX_FILES:
        raise HTTPException(400, f"Too many files (max {MAX_FILES} at once).")

    file_contents = []
    tmp_paths: list[str] = []
    text_parts = [f"[Pasted text]\n{text}"] if text else []
    labels: list[str] = []  # names of attachments sent to the model, in order
    total = 0
    try:
        for file in files:
            name = file.filename or "file"
            ext = os.path.splitext(name)[1].lower()
            mime = (file.content_type or "").lower()
            if mime not in FILE_TYPES:
                mime = EXT_TYPES.get(ext, mime)
            if mime not in FILE_TYPES:
                raise HTTPException(400, f'"{name}" is not supported. Please use JPG, PNG, PDF or .txt files.')
            raw = await file.read()
            if not raw:
                raise HTTPException(400, f'"{name}" is empty.')
            if len(raw) > MAX_FILE_BYTES:
                raise HTTPException(413, f'"{name}" is too large (max 15 MB per file).')
            total += len(raw)
            if total > MAX_TOTAL_BYTES:
                raise HTTPException(413, "The files are too large together (max 30 MB in total).")
            if mime == "text/plain":
                try:
                    file_text = raw.decode("utf-8-sig")
                except UnicodeDecodeError:
                    raise HTTPException(400, f'Could not read "{name}". Please save it as UTF-8 and try again.')
                if not file_text.strip():
                    raise HTTPException(400, f'"{name}" is empty.')
                text_parts.append(f"[Text file: {name}]\n{file_text.strip()}")
            else:
                with tempfile.NamedTemporaryFile(delete=False, suffix=FILE_TYPES[mime]) as tmp:
                    tmp.write(raw)
                    tmp_paths.append(tmp.name)
                labels.append(name)
                file_contents.append(FileContentWithMimeType(mime_type="image/jpeg" if mime == "image/jpg" else mime,
                                                             file_path=tmp.name))

        combined = "\n\n".join(text_parts)
        if len(combined) > MAX_TEXT_CHARS * 2:
            raise HTTPException(400, "The combined text is too long. Please send fewer files.")

        notice_id = str(uuid.uuid4())
        prompt = ANALYSE_PROMPT.format(today=today_iso())
        n_sources = len(labels) + len(text_parts)
        if n_sources > 1:
            message = (f"Analyse these {n_sources} inputs TOGETHER as one set of notice material "
                       "(they may be pages of one notice or several related notices, in Hindi, English or mixed). "
                       "Combine everything into one result, list deadlines from all of them, and keep the source of "
                       "each item in its details. In original_text, separate each source with a heading.")
        else:
            message = "Analyse the attached notice." if file_contents else "Analyse this notice."
        if labels:
            message += "\n\nAttached files, in order: " + ", ".join(labels)
        if combined:
            message += f"\n\nNOTICE TEXT:\n{combined}"

        try:
            chat = LlmChat(api_key=_key(), session_id=notice_id, system_message=prompt).with_model(*MODEL)
            user_msg = UserMessage(text=message, file_contents=file_contents) if file_contents else UserMessage(text=message)
            raw_reply = await chat.send_message(user_msg)
        except HTTPException:
            raise
        except Exception as e:
            raise _ai_error(e)
    finally:
        for pth in tmp_paths:
            os.unlink(pth)

    try:
        data = _parse_json(raw_reply)
    except (ValueError, json.JSONDecodeError):
        logger.error("Unparseable analysis reply: %s", raw_reply[:300])
        raise HTTPException(502, "The AI reply could not be read. Please try again.")

    if not isinstance(data.get("translation"), str) or not data.get("translation", "").strip():
        raise HTTPException(422, "No readable notice text was found. Try a clearer photo or paste the text.")

    analysis = _build_analysis(notice_id, data)
    await db.notices.insert_one({
        "id": notice_id,
        "original_text": analysis.original_text,
        "translation": analysis.translation,
        "created_at": datetime.now(timezone.utc),
        "messages": [],
        "analysis": analysis.model_dump(),
        "plan": PlanState(tasks=analysis.tasks).model_dump(),
    })
    return analysis


def _aware(dt: datetime) -> datetime:
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt


@router.get("/notices", response_model=list[NoticeSummary])
async def list_notices():
    docs = await db.notices.find(LIVE, {"_id": 0, "id": 1, "analysis.title": 1, "plan": 1,
                                                                   "created_at": 1}).sort("created_at", -1).to_list(100)
    out = []
    for d in docs:
        plan = d.get("plan") or {}
        tasks = plan.get("tasks") or []
        today = today_iso()
        upcoming = sorted(t["date"] for t in tasks if t.get("date") and t["date"] >= today)
        out.append(NoticeSummary(
            notice_id=d["id"], title=d["analysis"]["title"], created_at=_aware(d["created_at"]),
            task_count=len(tasks), done_count=len(set(plan.get("done_ids") or []) & {t["id"] for t in tasks}),
            next_date=upcoming[0] if upcoming else None, approved=bool(plan.get("approved")),
        ))
    return out


@router.get("/notices/{notice_id}", response_model=NoticeDetail)
async def get_notice(notice_id: str):
    d = await db.notices.find_one({"id": notice_id, **LIVE}, {"_id": 0})
    if not d:
        raise HTTPException(404, "This notice is no longer saved.")
    return NoticeDetail(analysis=Analysis(**d["analysis"]), plan=PlanState(**d["plan"]),
                        messages=[ChatMessage(**m) for m in d.get("messages", [])], created_at=_aware(d["created_at"]))


@router.put("/notices/{notice_id}/plan", response_model=PlanState)
async def save_plan(notice_id: str, plan: PlanState):
    res = await db.notices.update_one({"id": notice_id, **LIVE}, {"$set": {"plan": plan.model_dump()}})
    if res.matched_count == 0:
        raise HTTPException(404, "This notice is no longer saved.")
    return plan


@router.delete("/notices/{notice_id}", status_code=204)
async def delete_notice(notice_id: str):
    # Soft delete: hide from history, keep the record.
    res = await db.notices.update_one({"id": notice_id, **LIVE}, {"$set": {"deleted_at": datetime.now(timezone.utc)}})
    if res.matched_count == 0:
        raise HTTPException(404, "This notice is no longer saved.")


@router.post("/ask", response_model=AskResponse)
async def ask(req: AskRequest):
    question = req.question.strip()
    if not question:
        raise HTTPException(400, "Please type a question.")
    doc = await db.notices.find_one({"id": req.notice_id, "deleted_at": None}, {"_id": 0})
    if not doc:
        raise HTTPException(404, "Notice not found. Please analyse the notice again.")
    history = doc.get("messages", [])
    system = ASK_PROMPT.format(original=doc["original_text"], translation=doc["translation"])
    try:
        chat = LlmChat(
            api_key=_key(), session_id=f"ask-{req.notice_id}", system_message=system,
            initial_messages=[{"role": "system", "content": system}, *history[-10:]],
        ).with_model(*MODEL)
        answer = (await chat.send_message(UserMessage(text=question))).strip()
    except HTTPException:
        raise
    except Exception as e:
        raise _ai_error(e)
    new = [{"role": "user", "content": question}, {"role": "assistant", "content": answer}]
    await db.notices.update_one({"id": req.notice_id}, {"$push": {"messages": {"$each": new}}})
    return AskResponse(answer=answer, messages=[ChatMessage(**m) for m in history + new])


_tts_cache: dict[str, TtsResponse] = {}


def _generate_tts(text: str) -> TtsResponse:
    result = run_media_generation(TTS_ENDPOINT, {"text": text, "voice": TTS_VOICE, "output_format": "mp3_44100_128"},
                                  timeout_seconds=180)
    url = result["audio"]["url"]
    audio = requests.get(url, timeout=60)
    audio.raise_for_status()
    return TtsResponse(audio_base64=base64.b64encode(audio.content).decode(),
                       content_type=result["audio"].get("content_type") or "audio/mpeg")


@router.post("/tts", response_model=TtsResponse)
async def tts(req: TtsRequest):
    text = re.sub(r"https?://\S+|[*_#`]", "", req.text).strip()
    if not text:
        raise HTTPException(400, "There is no summary to read out.")
    text = text[:4500]
    key = hashlib.sha256(f"{TTS_ENDPOINT}|{TTS_VOICE}|{text}".encode()).hexdigest()
    if key in _tts_cache:
        return _tts_cache[key]
    _key()
    try:
        resp = await asyncio.to_thread(_generate_tts, text)
    except Exception:
        logger.exception("TTS failed")
        raise HTTPException(502, "Voice is temporarily unavailable. Please try again later.")
    _tts_cache[key] = resp
    return resp
