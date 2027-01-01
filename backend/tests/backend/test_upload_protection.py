from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
from threading import Event
from types import SimpleNamespace
from unittest.mock import Mock

import cv2
import httpx
import numpy as np
import pytest
from fastapi import HTTPException, UploadFile
from fastapi.testclient import TestClient
from PIL import Image
from starlette.datastructures import Headers

from app.api.deps import get_current_user
from app.api.routes import inspections, ocr
from app.core import rate_limit as limits
from app.core.config import settings
from app.main import app
from app.services import image_validator as validator
from app.services.image_quality import assess_image_quality


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setitem(app.dependency_overrides, get_current_user, lambda: SimpleNamespace(user_id="one"))
    monkeypatch.setitem(app.dependency_overrides, inspections._current_edit, lambda: None)
    monkeypatch.setattr(limits, "ocr_rate_limiter", limits.InMemoryRateLimiter(2))
    return TestClient(app)


def png():
    return cv2.imencode(".png", np.zeros((32, 32, 3), np.uint8))[1].tobytes()


def test_read_is_bounded_even_without_upload_metadata(monkeypatch):
    monkeypatch.setattr(settings, "max_upload_size_mb", 1)
    stream = BytesIO(b"a" * (2 * 1024**2))
    with pytest.raises(HTTPException) as err:
        validator.validate_and_decode_image(UploadFile(stream))
    assert err.value.status_code == 413
    assert stream.tell() == 1024**2 + 1


def test_image_header_rejected_before_raster_allocation(monkeypatch):
    raw = BytesIO()
    Image.new("1", (5000, 4100)).save(raw, "PNG")
    decode = Mock(side_effect=AssertionError("must not decode"))
    monkeypatch.setattr(cv2, "imdecode", decode)
    with pytest.raises(HTTPException) as err:
        validator.validate_and_decode_image(UploadFile(BytesIO(raw.getvalue())))
    assert err.value.detail["error"]["code"] == "IMAGE_DIMENSIONS_TOO_LARGE"
    decode.assert_not_called()


def test_mime_mismatch_and_animated_images_rejected():
    with pytest.raises(HTTPException) as err:
        validator.validate_and_decode_image(UploadFile(BytesIO(png()), headers=Headers({"content-type":"image/jpeg"})))
    assert err.value.status_code == 415
    data = BytesIO()
    Image.new("RGB", (16, 16)).save(data, "PNG", save_all=True,
                                    append_images=[Image.new("RGB", (16, 16), "white")])
    with pytest.raises(HTTPException) as err:
        validator.validate_and_decode_image(UploadFile(BytesIO(data.getvalue())))
    assert err.value.status_code == 400


@pytest.mark.asyncio
@pytest.mark.parametrize("path", ["/api/ocr/analyze", "/api/inspections/example/captures"])
async def test_chunked_body_limit_and_cors(path, monkeypatch):
    monkeypatch.setattr(settings, "max_upload_size_mb", 1)
    async def chunks():
        yield b'--x\r\nContent-Disposition: form-data; name="image"; filename="a.png"\r\n\r\n'
        yield b"x" * 1024**2
        yield b"x" * 65536
        pytest.fail("oversized body was not stopped")

    origin = settings.cors_origins[0]
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://local") as http:
        result = await http.post(path, content=chunks(), headers={
            "Content-Type":"multipart/form-data; boundary=x", "Origin":origin,
        })
    assert result.status_code == 413
    assert result.json()["error"]["code"] == "IMAGE_TOO_LARGE"
    assert result.headers["access-control-allow-origin"] == origin


def test_limits_are_atomic_expire_and_bound_keys(monkeypatch):
    clock = Mock(return_value=1)
    monkeypatch.setattr(limits, "time", SimpleNamespace(monotonic=clock))
    limiter = limits.InMemoryRateLimiter(3, max_keys=2)
    with ThreadPoolExecutor(8) as pool:
        assert sum(pool.map(limiter.is_allowed, ["a"] * 30)) == 3
    assert limiter.is_allowed("b")
    assert not limiter.is_allowed("c")
    clock.return_value = 61
    assert limiter.is_allowed("c") and limiter.is_allowed("a")


def test_ocr_quota_shared_by_routes_and_scoped_to_inspector(client, monkeypatch):
    for _ in range(2):
        assert client.post("/api/ocr/analyze", files={"image":("bad", b"x")}).status_code == 415
    response = client.post("/api/inspections/id/captures", data={"view_id":"FRONT"},
                           files={"image":("photo.png", png())})
    assert response.status_code == 429 and response.headers["retry-after"] == "60"
    monkeypatch.setitem(app.dependency_overrides, get_current_user, lambda: SimpleNamespace(user_id="two"))
    assert client.post("/api/ocr/analyze", files={"image":("bad", b"x")}).status_code == 415


def test_busy_upload_fails_fast_and_slot_recovers(client, monkeypatch):
    started, finish = Event(), Event()
    def wait_for_release(_):
        started.set()
        assert finish.wait(10)
        return []
    monkeypatch.setattr(ocr, "analyze_image", wait_for_release)
    with ThreadPoolExecutor(1) as pool:
        first = pool.submit(client.post, "/api/ocr/analyze", files={"image":("a.png", png())})
        try:
            assert started.wait(5)
            response = client.post("/api/inspections/id/captures", data={"view_id":"BACK"},
                                   files={"image":("b.png", png())})
            assert response.status_code == 503 and response.headers["retry-after"] == "5"
            assert response.json()["error"]["code"] == "OCR_BUSY"
        finally:
            finish.set()
        assert first.result().status_code == 200
    assert client.post("/api/ocr/analyze", files={"image":("bad", b"x")}).status_code == 415


@pytest.mark.parametrize("route,attr", [("login","login_limiter"), ("register","registration_limiter")])
def test_auth_quota_before_password_work(client, monkeypatch, route, attr):
    if route == "register":
        monkeypatch.setitem(app.dependency_overrides, get_current_user, lambda: SimpleNamespace(role="ADMIN"))
    limiter = limits.InMemoryRateLimiter(1)
    monkeypatch.setattr(limits, attr, limiter)
    assert limiter.is_allowed("testclient")
    response = client.post("/api/auth/" + route, json={}, headers={"X-Forwarded-For":"192.0.2.4"})
    assert response.status_code == 429
    assert response.headers["retry-after"] == "60"


def test_quality_statistics_match_full_precision():
    image = np.random.default_rng(42).integers(0, 256, (301, 472, 3), dtype=np.uint8)
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    assessment = assess_image_quality(image)
    assert assessment.blur_score == round(float(cv2.Laplacian(gray, cv2.CV_64F).var()), 2)
    assert assessment.brightness == round(float(gray.mean()), 2)


def test_declared_size_rejected_before_auth_and_non_upload_body_capped(client):
    for path in ("/api/auth/login", "/api/ocr/analyze", "/api/inspections/example/captures"):
        result = client.post(path, headers={"Content-Length":"99999999"}, content=b"x")
        assert result.status_code == 413
    assert client.post("/api/auth/login", content=b"x" * 65537).status_code == 413


def test_timeout_releases_upload_capacity(client, monkeypatch):
    monkeypatch.setattr("app.core.request_limits.BODY_TIMEOUT_SECONDS", 0)
    for _ in range(5):
        response = client.post("/api/ocr/analyze", files={"image":("x.png", png())})
        assert response.status_code == 408


def test_dense_result_stops_before_storage_or_provider(client, monkeypatch):
    monkeypatch.setattr(settings, "max_ocr_lines", 1)
    monkeypatch.setitem(app.dependency_overrides, inspections._current_edit,
                        lambda: SimpleNamespace(capture_plan_id="plan_software_1", lifecycle_status="DRAFT"))
    store = Mock(side_effect=AssertionError("must not store"))
    provider = Mock(side_effect=AssertionError("must not send"))
    monkeypatch.setattr(inspections.default_storage_adapter, "store", store)
    monkeypatch.setattr(inspections.default_contextual_vision_service, "analyze_capture", provider)
    for module, path in [(ocr, "/api/ocr/analyze"), (inspections, "/api/inspections/id/captures")]:
        monkeypatch.setattr(module, "analyze_image", lambda _: [SimpleNamespace(text="line")] * 2)
        result = client.post(path, data={"view_id":"FRONT"}, files={"image":("x.png", png())})
        assert result.status_code == 413
        assert result.json()["error"]["code"] == "OCR_WORKLOAD_EXCEEDED"
    store.assert_not_called()
    provider.assert_not_called()


def test_anonymous_inspection_request_stops_before_repository(monkeypatch):
    lookup = Mock(side_effect=AssertionError("must authenticate first"))
    monkeypatch.setattr(inspections, "_get_or_load_session", lookup)
    response = TestClient(app).get("/api/inspections/missing")
    assert response.status_code == 401
    lookup.assert_not_called()


def test_production_rejects_sample_keys_without_echoing_input():
    from secrets import token_hex
    from app.core.config import Settings
    from pydantic import ValidationError
    for key in ("", "short-key", "change_me_in_production_jwt_secret_key",
                "drishti_dev_insecure_jwt_secret_key_change_in_production"):
        with pytest.raises(ValidationError) as error:
            Settings(_env_file=None, app_env="production", jwt_secret_key=key)
        if key:
            assert key not in str(error.value)
    config = Settings(_env_file=None, app_env="prod", app_debug=True, jwt_secret_key=token_hex(32),
                      database_url=f"postgresql://service:{token_hex(20)}@db/internal?sslmode=verify-full",
                      minio_endpoint="objects.example.org", minio_secure=True, minio_access_key="capture-service", minio_secret_key=token_hex(20),
                      cors_origins=["https://portal.example.org"], admin_bootstrap_password="", gemini_enabled=False)
    assert not config.app_debug


@pytest.mark.parametrize("missing", ["exp", "sub"])
def test_tokens_must_expire_and_identify_an_account(monkeypatch, missing):
    import jwt
    import time
    from secrets import token_hex
    from app.core.security import decode_access_token
    key = token_hex(32)
    monkeypatch.setattr(settings, "jwt_secret_key", key)
    claims = {"exp":int(time.time()) + 60, "sub":"inspector"}
    claims.pop(missing)
    with pytest.raises(jwt.MissingRequiredClaimError):
        decode_access_token(jwt.encode(claims, key, algorithm=settings.jwt_algorithm))
