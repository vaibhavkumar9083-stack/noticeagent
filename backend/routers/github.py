"""Turn an approved task plan into GitHub issues on the owner's connected account."""
import hmac
import logging
import os
import time
from datetime import datetime

import httpx
from fastapi import APIRouter, HTTPException

from lib.dates import today_iso
from models.github import CreatedIssue, GithubIssuesRequest, GithubIssuesResponse, GithubStatus

router = APIRouter(prefix="/github")
logger = logging.getLogger(__name__)

GH_API = "https://api.github.com"
MAX_TASKS = 30
# Due-date labels: urgent = overdue, today or tomorrow; this week = 2-7 days away.
LABELS = {
    "urgent": {"color": "d73a4a", "description": "Due today, tomorrow or overdue (NoticeAgent)"},
    "this week": {"color": "fbca04", "description": "Due within the next 7 days (NoticeAgent)"},
}
_tokens: dict[str, tuple[str, float]] = {}


class ConnectorError(Exception):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code


def _connectors_base() -> str:
    return ((os.environ.get("INTEGRATION_PROXY_URL") or "").strip() or "https://integrations.emergentagent.com").rstrip("/")


def _expiry(expires_at: str | None) -> float:
    try:
        return datetime.fromisoformat(expires_at.replace("Z", "+00:00")).timestamp()
    except (AttributeError, ValueError):
        return time.time() + 300


async def provider_token(connection_id: str, fresh: bool = False) -> str:
    token, expires = _tokens.get(connection_id, ("", 0.0))
    if token and not fresh and time.time() < expires - 60:
        return token
    async with httpx.AsyncClient(timeout=15) as client:
        r = await client.post(
            _connectors_base() + "/connectors/v2/access-token",
            headers={"Authorization": f"Bearer {os.environ['EMERGENT_LLM_KEY']}"},
            json={"connection_id": connection_id},
        )
    body = r.json()
    if r.status_code != 200:
        raise ConnectorError(body.get("code", "provider_error"), body.get("message", r.text))
    _tokens[connection_id] = (body["access_token"], _expiry(body.get("expires_at")))
    return body["access_token"]


async def call_github(method: str, path: str, **kwargs) -> httpx.Response:
    connection_id = os.environ["GITHUB_CONNECTION_ID"]
    headers = {"Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "NoticeAgent"}
    r: httpx.Response | None = None
    for fresh in (False, True):
        token = await provider_token(connection_id, fresh=fresh)
        async with httpx.AsyncClient(timeout=30) as client:
            r = await client.request(method, GH_API + path, headers={**headers, "Authorization": f"Bearer {token}"}, **kwargs)
        if r.status_code != 401:
            return r
    assert r is not None
    return r


def _configured() -> bool:
    return all(os.environ.get(k) for k in ("GITHUB_CONNECTION_ID", "GITHUB_REPO", "OWNER_PASSCODE"))


@router.get("/status", response_model=GithubStatus)
async def status():
    return GithubStatus(configured=_configured(), repo=os.environ.get("GITHUB_REPO") if _configured() else None)


def due_label(date: str | None, today: str) -> str | None:
    if not date:
        return None
    days = (datetime.fromisoformat(date) - datetime.fromisoformat(today)).days
    if days <= 1:
        return "urgent"
    if days <= 7:
        return "this week"
    return None


async def _ensure_labels(repo: str, needed: set[str]) -> None:
    for name in needed:
        r = await call_github("POST", f"/repos/{repo}/labels", json={"name": name, **LABELS[name]})
        if r.status_code not in (201, 422):  # 422 = label already exists
            logger.warning("Label create failed for %s: %s", name, r.status_code)


def _issue_title(t) -> str:
    when = t.date + (f" {t.time}" if t.time else "") if t.date else "no date"
    return f"{t.title.strip()[:200]} (due {when})"


def _issue_body(t, notice_title: str) -> str:
    lines = [
        f"**From notice:** {notice_title}",
        f"**Date:** {t.date or 'Not mentioned'}",
        f"**Time:** {t.time or 'Not mentioned'}",
    ]
    if t.notes.strip():
        lines += ["", t.notes.strip()]
    lines += ["", "_Created by NoticeAgent from an approved task plan._"]
    return "\n".join(lines)


@router.post("/issues", response_model=GithubIssuesResponse)
async def create_issues(req: GithubIssuesRequest):
    if not _configured():
        raise HTTPException(503, "GitHub is not set up for this app.")
    if not hmac.compare_digest(req.passcode.strip().encode(), os.environ["OWNER_PASSCODE"].encode()):
        raise HTTPException(403, "Wrong passcode.")
    tasks = [t for t in req.tasks if t.title.strip()]
    if not tasks:
        raise HTTPException(400, "There are no tasks to send.")
    if len(tasks) > MAX_TASKS:
        raise HTTPException(400, f"Too many tasks (max {MAX_TASKS}).")

    repo = os.environ["GITHUB_REPO"]
    today = today_iso()
    labels = {id(t): due_label(t.date, today) for t in tasks}
    created: list[CreatedIssue] = []
    failed: list[str] = []
    try:
        await _ensure_labels(repo, {lbl for lbl in labels.values() if lbl})
    except ConnectorError as e:
        logger.error("GitHub token error: %s", e.code)
    for t in tasks:  # one at a time: GitHub dislikes bursts of writes
        payload = {"title": _issue_title(t), "body": _issue_body(t, req.notice_title)}
        if labels[id(t)]:
            payload["labels"] = [labels[id(t)]]
        try:
            r = await call_github("POST", f"/repos/{repo}/issues", json=payload)
        except ConnectorError as e:
            logger.error("GitHub token error: %s", e.code)
            if e.code == "connection_expired":
                raise HTTPException(409, "The GitHub connection has expired. Reconnect GitHub in the Emergent chat.")
            raise HTTPException(502, "Could not reach GitHub right now. Please try again.")
        if r.status_code == 201:
            d = r.json()
            created.append(CreatedIssue(title=d["title"], number=d["number"], url=d["html_url"],
                                        label=labels[id(t)]))
        else:
            logger.error("GitHub issue create failed: %s %s", r.status_code, r.text[:200])
            if r.status_code in (403, 404) and not created:
                raise HTTPException(502, "GitHub refused the request. Reconnect GitHub in the Emergent chat to allow changes.")
            failed.append(t.title)
    return GithubIssuesResponse(repo=repo, created=created, failed=failed)
