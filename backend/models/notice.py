from datetime import datetime

from pydantic import BaseModel


class Deadline(BaseModel):
    title: str
    date: str | None = None  # YYYY-MM-DD, None when not mentioned
    time: str | None = None  # HH:MM 24h, None when not mentioned
    venue: str = "Not mentioned"
    details: str = "Not mentioned"


class Clash(BaseModel):
    date: str
    time: str | None = None
    items: list[str]
    note: str


class Task(BaseModel):
    id: str
    title: str
    date: str | None = None
    time: str | None = None
    notes: str = ""


class Analysis(BaseModel):
    notice_id: str
    title: str
    detected_language: str
    original_text: str
    translation: str
    summary: str
    deadlines: list[Deadline]
    rules: list[str]
    clashes: list[Clash]
    unclear_points: list[str]
    tasks: list[Task]


class AskRequest(BaseModel):
    notice_id: str
    question: str


class ChatMessage(BaseModel):
    role: str  # "user" | "assistant"
    content: str


class AskResponse(BaseModel):
    answer: str
    messages: list[ChatMessage]


class TtsRequest(BaseModel):
    text: str


class TtsResponse(BaseModel):
    audio_base64: str
    content_type: str


class PlanState(BaseModel):
    tasks: list[Task]
    done_ids: list[str] = []
    approved: bool = False


class NoticeSummary(BaseModel):
    notice_id: str
    title: str
    created_at: datetime
    task_count: int
    done_count: int
    next_date: str | None = None
    approved: bool


class NoticeDetail(BaseModel):
    analysis: Analysis
    plan: PlanState
    messages: list[ChatMessage]
    created_at: datetime
