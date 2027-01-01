"""Local safeguards for optional external package reading."""
from datetime import datetime, timezone
from io import BytesIO
from threading import Lock

import cv2
import numpy as np
from PIL import Image

from app.core import budget as shared_budget
from app.core.config import settings
from app.services.image_validator import check_dimensions, upload_limit


class DailyBudget:
    """Production workers share the UTC allowance. Development uses local counters."""

    def __init__(self):
        self._lock = Lock()
        self._day = None
        self._used = 0

    def reserve(self, limit: int) -> bool:
        if settings.production:
            return shared_budget.reserve("vision", "project", limit, daily=True) is True
        with self._lock:
            day = datetime.now(timezone.utc).date()
            if self._day is None or day > self._day:
                self._day, self._used = day, 0
            if self._used >= limit:
                return False
            self._used += 1
            return True


budget = DailyBudget()


def outbound_image(source: bytes, media_type: str) -> bytes:
    """Encode only the same oriented BGR raster used for OCR, without source metadata."""
    if len(source) > upload_limit():
        raise ValueError("Oversize input")
    with Image.open(BytesIO(source), formats=("JPEG", "PNG")) as header:
        check_dimensions(*header.size)
        if "A" in header.getbands() or "transparency" in header.info:
            # Do not reveal hidden RGB content by dropping transparency.
            raise ValueError("Transparency not supported externally")
        if getattr(header, "is_animated", False) or Image.MIME[header.format] != media_type:
            raise ValueError("Unsupported image")
    pixels = cv2.imdecode(np.frombuffer(source, np.uint8), cv2.IMREAD_COLOR)
    if pixels is None:
        raise ValueError("Invalid image")
    height, width = pixels.shape[:2]
    check_dimensions(width, height)
    ok, encoded = cv2.imencode(".png" if media_type == "image/png" else ".jpg", pixels)
    # Leave headroom for base64 expansion and the structured request.
    if not ok or encoded.nbytes > 14_000_000:
        raise ValueError("Cannot prepare bounded provider image")
    return encoded.tobytes()
