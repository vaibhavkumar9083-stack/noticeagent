"""Fal through the Emergent proxy: queue inference only (copied from the AI skill's proxy contract)."""
import json
import os
import time
from typing import Any
from urllib.parse import urlparse

import requests

PROXY = os.environ.get("INTEGRATION_PROXY_URL", "https://integrations.emergentagent.com").rstrip("/")
CONTROL_BASE = f"{PROXY}/api/v1/fal"
PUBLIC_QUEUE_BASE = f"{CONTROL_BASE}/queue"
QUEUE_ORIGIN = "https://queue.fal.run"


class UniversalMediaError(Exception):
    def __init__(self, message: str, details: list | None = None):
        super().__init__(message)
        self.details = details or []


def _fal_details(raw) -> list:
    try:
        d = json.loads(raw) if isinstance(raw, str) else raw
    except ValueError:
        return []
    d = d.get("detail") if isinstance(d, dict) else d
    return [x for x in d if isinstance(x, dict)] if isinstance(d, list) else []


class InsufficientCreditsError(UniversalMediaError):
    pass


def _headers(extra: dict | None = None) -> dict:
    h = {"Authorization": f"Bearer {os.environ['EMERGENT_LLM_KEY']}", "Content-Type": "application/json"}
    if os.environ.get("job_id"):
        h["X-App-ID"] = h["X-Job-ID"] = os.environ["job_id"]
    if os.environ.get("run_id"):
        h["X-Environment-ID"] = os.environ["run_id"]
    return {**h, **(extra or {})}


def _trusted_queue_url(value: str) -> str:
    c, base = urlparse(value), urlparse(PUBLIC_QUEUE_BASE)
    if (c.scheme != base.scheme or c.netloc != base.netloc or c.username or c.password
            or c.fragment or not c.path.startswith(base.path.rstrip("/") + "/")):
        raise UniversalMediaError("Proxy returned an untrusted media queue URL")
    return value


def _get_with_retry(url: str, timeout: int, deadline: float, attempts: int = 5) -> requests.Response:
    delay = 1
    for i in range(attempts):
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            raise UniversalMediaError("Timed out waiting for media generation")
        try:
            return requests.get(url, headers=_headers(), timeout=min(timeout, remaining))
        except (requests.ConnectTimeout, requests.ReadTimeout, requests.ConnectionError) as exc:
            if i == attempts - 1:
                raise UniversalMediaError("Polling failed after transient network errors") from exc
            time.sleep(max(0, min(delay, deadline - time.monotonic())))
            delay *= 2
    raise AssertionError("unreachable")


def run_media_generation(endpoint_id: str, payload: dict[str, Any], timeout_seconds: int = 900) -> dict:
    submit = requests.post(f"{CONTROL_BASE}/proxy", json=payload, timeout=60,
                           headers=_headers({"X-Fal-Target-Url": f"{QUEUE_ORIGIN}/{endpoint_id}"}))
    if submit.status_code == 402:
        raise InsufficientCreditsError("Insufficient Universal Key credits for this generation")
    submit.raise_for_status()  # never retry the submit
    body = submit.json()
    status_url, response_url = _trusted_queue_url(body["status_url"]), _trusted_queue_url(body["response_url"])

    deadline = time.monotonic() + timeout_seconds
    while time.monotonic() < deadline:
        r = _get_with_retry(status_url, 30, deadline)
        r.raise_for_status()
        st = r.json()
        status = (st.get("status") or "").upper()
        if status in {"COMPLETED", "OK"}:
            if st.get("error"):
                raise UniversalMediaError(f"Media generation failed: {st['error']}", _fal_details(st["error"]))
            result = _get_with_retry(response_url, 60, deadline)
            if result.status_code == 502:
                try:
                    pe = ((result.json().get("error") or {}).get("details") or {}).get("provider_error")
                except (ValueError, AttributeError):
                    pe = None
                raise UniversalMediaError(f"Media generation failed: {pe or result.text[:300]}", _fal_details(pe))
            result.raise_for_status()
            return result.json()
        if status in {"FAILED", "CANCELLED", "CANCELED", "ERROR"}:
            raise UniversalMediaError(f"Media generation failed: {status}")
        time.sleep(2)
    raise UniversalMediaError("Timed out waiting for media generation")
