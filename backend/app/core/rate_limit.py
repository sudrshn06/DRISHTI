import time
from collections import OrderedDict, deque
from threading import BoundedSemaphore, Lock

from starlette.concurrency import run_in_threadpool
from app.core import budget
from fastapi import Depends, HTTPException, Request

from app.api.deps import get_current_user
from app.core.config import settings

class InMemoryRateLimiter:
    def __init__(self, requests_per_minute: int, max_keys=4096):
        self.requests_per_minute = requests_per_minute
        self._history = OrderedDict()
        self._lock = Lock()
        self.max_keys = max_keys

    def is_allowed(self, key: str) -> bool:
        with self._lock:
            now = time.monotonic()
            cutoff = now - 60
            # Ordered by last accepted request. Do not evict live quotas.
            while self._history and next(iter(self._history.values()))[-1] <= cutoff:
                self._history.popitem(last=False)
            if key not in self._history and len(self._history) >= self.max_keys:
                return False
            recent = self._history.setdefault(key, deque())
            while recent and recent[0] <= cutoff:
                recent.popleft()
            if len(recent) >= self.requests_per_minute:
                return False
            recent.append(now)
            self._history.move_to_end(key)
            return True


ocr_rate_limiter = InMemoryRateLimiter(settings.ocr_requests_per_minute)
login_limiter = InMemoryRateLimiter(settings.login_requests_per_minute)
registration_limiter = InMemoryRateLimiter(settings.registration_requests_per_minute)
ocr_slot = BoundedSemaphore(1)


async def enforce(scope, limiter, key):
    if settings.production:
        allowed = await run_in_threadpool(budget.reserve, scope, key, limiter.requests_per_minute)
        if allowed is None:
            raise HTTPException(503, "Request capacity unavailable.", headers={"Retry-After": "5"})
    else:
        allowed = limiter.is_allowed(key)
    if not allowed:
        raise HTTPException(429, headers={"Retry-After": "60"}, detail={"error": {
            "code": "RATE_LIMIT_EXCEEDED", "message": "Too many requests. Retry in one minute."
        }})


async def limit_login(request: Request):
    await enforce("login", login_limiter, request.client.host if request.client else "unknown")


async def limit_registration(request: Request):
    await enforce("registration", registration_limiter, request.client.host if request.client else "unknown")


def check_ocr_workload(lines):
    # Bound pairwise visual comparisons and extraction. Never silently truncate evidence.
    if len(lines) > settings.max_ocr_lines or sum(len(line.text) for line in lines) > 65536:
        raise HTTPException(413, detail={"error": {
            "code": "OCR_WORKLOAD_EXCEEDED",
            "message": "Too much text for one photograph. Capture separate label panels."
        }})


async def check_ocr_rate_limit(current_user=Depends(get_current_user)):
    # Reserve before decoding. Reject overload rather than queuing large images.
    if not ocr_slot.acquire(blocking=False):
        raise HTTPException(503, headers={"Retry-After": "5"}, detail={"error": {
            "code": "OCR_BUSY", "message": "Another photograph is processing. Retry shortly."
        }})
    try:
        await enforce("ocr", ocr_rate_limiter, current_user.user_id)
        yield
    finally:
        ocr_slot.release()


history_limiter = InMemoryRateLimiter(settings.history_requests_per_minute)
export_limiter = InMemoryRateLimiter(settings.export_requests_per_minute)
render_slot = BoundedSemaphore(1)


async def limit_history(user=Depends(get_current_user)):
    await enforce("history", history_limiter, user.user_id)


async def limit_export(user=Depends(get_current_user)):
    await enforce("export", export_limiter, user.user_id)
    if not render_slot.acquire(blocking=False):
        raise HTTPException(503, "Report generation busy.", headers={"Retry-After": "5"})
    try:
        yield
    finally:
        render_slot.release()
