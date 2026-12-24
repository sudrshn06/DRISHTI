"""Bound request bodies before FastAPI parses multipart files or JSON."""
import re
import asyncio
from threading import BoundedSemaphore

from fastapi import HTTPException
from starlette.formparsers import MultiPartException
from starlette.responses import JSONResponse

from app.services.image_validator import upload_limit

BODY_TIMEOUT_SECONDS = 60

class RequestLimits:
    def __init__(self, app):
        self.app = app
        self.uploads = BoundedSemaphore(4)

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] not in {"POST", "PUT", "PATCH", "DELETE"}:
            return await self.app(scope, receive, send)

        path = scope["path"].rstrip("/")
        upload = path == "/api/ocr/analyze" or re.fullmatch(r"/api/inspections/[^/]+/captures", path)
        limit = 64 * 1024 + (upload_limit() if upload else 0)
        too_large = JSONResponse({"error": {
            "code": "IMAGE_TOO_LARGE" if upload else "REQUEST_TOO_LARGE",
            "message": "Request exceeds the allowed size.",
        }}, status_code=413)
        lengths = [v for k, v in scope["headers"] if k == b"content-length"]
        if lengths:
            value = lengths[0]
            if len(lengths) != 1 or not value.isdigit() or len(value) > 20:
                return await JSONResponse({"error": {"code": "INVALID_CONTENT_LENGTH",
                    "message": "Invalid content length."}}, status_code=400)(scope, receive, send)
            if int(value) > limit:
                return await too_large(scope, receive, send)

        if upload and not self.uploads.acquire(blocking=False):
            return await JSONResponse({"error": {"code": "UPLOAD_BUSY",
                "message": "Upload capacity reached. Retry shortly."}},
                status_code=503, headers={"Retry-After": "5"})(scope, receive, send)
        remaining = limit
        deadline = asyncio.get_running_loop().time() + BODY_TIMEOUT_SECONDS
        rejection = None

        async def bounded_receive():
            nonlocal remaining, rejection
            try:
                message = await asyncio.wait_for(receive(), timeout=deadline - asyncio.get_running_loop().time())
            except asyncio.TimeoutError:
                rejection = JSONResponse({"error": {"code": "REQUEST_TIMEOUT",
                    "message": "Request body took too long. Please retry."}}, status_code=408)
                message = {}
            remaining -= len(message.get("body", b""))
            if remaining < 0:
                rejection = too_large
            if rejection is not None:
                # Starlette closes any spooled multipart files on this exception.
                if any(k == b"content-type" and v.lower().startswith(b"multipart/") for k, v in scope["headers"]):
                    raise MultiPartException("Request body rejected")
                raise HTTPException(rejection.status_code, detail="Request body rejected")
            return message

        async def bounded_send(message):
            if rejection is None:
                await send(message)
            elif message["type"] == "http.response.start":
                await rejection(scope, receive, send)

        try:
            await self.app(scope, bounded_receive, bounded_send)
        finally:
            if upload:
                self.uploads.release()
