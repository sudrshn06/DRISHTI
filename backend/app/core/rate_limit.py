import time
from collections import OrderedDict, deque
from threading import BoundedSemaphore, Lock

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


def enforce(limiter, key):
    if not limiter.is_allowed(key):
        raise HTTPException(429, headers={"Retry-After": "60"}, detail={"error": {
            "code": "RATE_LIMIT_EXCEEDED", "message": "Too many requests. Retry in one minute."
        }})


async def limit_login(request: Request):
    enforce(login_limiter, request.client.host if request.client else "unknown")


async def limit_registration(request: Request):
    enforce(registration_limiter, request.client.host if request.client else "unknown")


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
        enforce(ocr_rate_limiter, current_user.user_id)
        yield
    finally:
        ocr_slot.release()
