"""Privacy regressions. All provider traffic terminates at a mock transport."""
import base64
import hashlib
import json
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO

import cv2
import httpx
import numpy as np
import pytest
from fastapi import UploadFile
from PIL import Image, ImageDraw, PngImagePlugin
from starlette.datastructures import Headers

from app.core.config import settings
from app.services import vision_privacy
from app.services.contextual_vision_service import ContextualVisionService
from app.services.gemini_package_reader import GeminiPackageReader
from app.services.image_validator import validate_and_decode_image


def tagged(fmt, orientation):
    image = Image.new("RGB", (240, 160), "white")
    ImageDraw.Draw(image).rectangle((20, 40, 79, 69), fill="black")
    exif = Image.Exif()
    exif[274] = orientation
    exif[272] = "private-camera"
    exif[34853] = {1: "N", 2: (1, 2, 3)}
    info = PngImagePlugin.PngInfo()
    info.add_text("Description", "private-location")
    output = BytesIO()
    image.save(output, fmt, exif=exif, pnginfo=info)
    return output.getvalue() + b"private-trailer"


@pytest.mark.parametrize("orientation", range(1, 9))
@pytest.mark.parametrize("fmt", ["JPEG", "PNG"])
def test_provider_pixels_follow_ocr_geometry_without_metadata(fmt, orientation):
    raw = tagged(fmt, orientation)
    mime = "image/" + fmt.lower()
    file = UploadFile(BytesIO(raw), headers=Headers({"content-type": mime}))
    pixels, digest = validate_and_decode_image(file)
    sent = vision_privacy.outbound_image(raw, mime)
    assert digest == hashlib.sha256(file.file.getvalue()).hexdigest() == hashlib.sha256(raw).hexdigest()
    assert b"private-" not in sent
    with Image.open(BytesIO(sent)) as clean:
        assert clean.format == fmt and not clean.getexif()
        assert not {"icc_profile", "comment", "Description", "xmp"}.intersection(clean.info)
    decoded = cv2.imdecode(np.frombuffer(sent, np.uint8), cv2.IMREAD_COLOR)
    assert decoded.shape == pixels.shape
    if fmt == "JPEG" and orientation >= 5:
        assert decoded.shape[:2] == (240, 160)
    def box(raster):
        return cv2.boundingRect((raster[:, :, 0] < 100).astype(np.uint8))
    assert box(decoded) == box(pixels)
    assert box(decoded)[2] * box(decoded)[3] == 1800


@pytest.mark.asyncio
@pytest.mark.parametrize("enabled,approved,limit,reason", [
    (False, True, 3, "FEATURE_DISABLED"),
    (True, False, 3, "PROCESSING_NOT_APPROVED"),
    (True, True, 0, "LOCAL_DAILY_LIMIT"),
])
async def test_closed_gate_prevents_even_image_preparation(monkeypatch, enabled, approved, limit, reason):
    monkeypatch.setattr(settings, "gemini_processing_approved", approved)
    monkeypatch.setattr(settings, "gemini_daily_request_limit", limit)
    monkeypatch.setattr(vision_privacy, "outbound_image", lambda *_: pytest.fail("decoded"))
    async with httpx.AsyncClient(transport=httpx.MockTransport(lambda _: pytest.fail("network"))) as client:
        result = await GeminiPackageReader(enabled=enabled, api_key="synthetic", client=client).analyze_package(
            image_bytes=b"invalid", media_type="image/png", view_id="FRONT")
    assert result.metadata.failure_code == reason


@pytest.mark.asyncio
async def test_wire_minimization_and_local_audit(approved_vision_mock, monkeypatch, caplog):
    monkeypatch.setattr(settings, "gemini_daily_request_limit", 1)
    raw = tagged("JPEG", 6)
    digest = hashlib.sha256(raw).hexdigest()
    requests = []

    def handle(request):
        requests.append(request)
        response = {"unexpected": "private-raw-response", "verdict": "PASS"}
        return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": json.dumps(response)}]}}]})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handle)) as client:
        service = ContextualVisionService(GeminiPackageReader(enabled=True, api_key="synthetic", client=client))
        args = dict(inspection_id="private-inspection", capture_id="private-capture", view_id="BACK",
                    image_sha256=digest, image_bytes=raw, media_type="image/jpeg")
        audit = await service.analyze_capture(**args)
        blocked = await service.analyze_capture(**args)
    assert blocked.analysis.metadata.failure_code == "LOCAL_DAILY_LIMIT"
    assert audit.analysis.metadata.failure_code == "SCHEMA_VALIDATION_FAILED"
    assert "private-raw-response" not in caplog.text
    assert audit.capture_evidence[0].image_sha256 == digest
    assert audit.capture_evidence[0].capture_id == "private-capture"
    assert len(requests) == 1
    body = requests[0].content
    assert b"private-" not in body and digest.encode() not in body
    part = json.loads(body)["contents"][0]["parts"][0]["inlineData"]
    assert part["mimeType"] == "image/jpeg"
    assert base64.b64decode(part["data"]) == vision_privacy.outbound_image(raw, "image/jpeg")


def test_budget_is_atomic():
    quota = vision_privacy.DailyBudget()
    with ThreadPoolExecutor(8) as pool:
        assert sum(pool.map(quota.reserve, [3] * 50)) == 3


@pytest.mark.asyncio
async def test_unsafe_image_never_falls_back_to_original(approved_vision_mock):
    stream = BytesIO()
    Image.new("RGBA", (16, 16), (255, 0, 0, 0)).save(stream, "PNG")
    async with httpx.AsyncClient(transport=httpx.MockTransport(lambda _: pytest.fail("network"))) as client:
        reader = GeminiPackageReader(enabled=True, api_key="synthetic", client=client)
        for raw in (stream.getvalue(), b"bad image"):
            result = await reader.analyze_package(image_bytes=raw, media_type="image/png", view_id="TOP")
            assert result.metadata.failure_code == "IMAGE_PREPARATION_FAILED"


@pytest.mark.asyncio
async def test_provider_redirect_never_forwards_evidence(approved_vision_mock, sample_image):
    calls = []

    def redirect(request):
        calls.append(request.url.host)
        return httpx.Response(307, headers={"location": "https://other.example.org/"})

    async with httpx.AsyncClient(transport=httpx.MockTransport(redirect), follow_redirects=True) as client:
        reader = GeminiPackageReader(enabled=True, api_key="synthetic", client=client)
        result = await reader.analyze_package(image_bytes=sample_image("PNG"), media_type="image/png",
                                              view_id="FRONT")
    assert calls == ["generativelanguage.googleapis.com"]
    assert result.metadata.failure_code == "HTTP_307"


def test_budget_rolls_over_only_on_new_utc_day(monkeypatch):
    from datetime import datetime, timezone
    from unittest.mock import Mock

    clock = Mock()
    monkeypatch.setattr(vision_privacy, "datetime", clock)
    budget = vision_privacy.DailyBudget()
    for day, allowed in ((2, True), (2, False), (1, False), (3, True)):
        clock.now.return_value = datetime(2026, 1, day, tzinfo=timezone.utc)
        assert budget.reserve(1) is allowed
        clock.now.assert_called_with(timezone.utc)
