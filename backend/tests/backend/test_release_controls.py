"""Synthetic release checks against a migrated disposable database."""
from concurrent.futures import ThreadPoolExecutor
from uuid import uuid4
from types import SimpleNamespace

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from pydantic import ValidationError
from sqlalchemy import text

from app.core import budget, rate_limit
from app.core.config import settings
from app.main import app
from app.schemas.case import CaseExportRequest
from app.schemas.user import LoginRequest
from app.services import image_store, vision_privacy


def test_shared_quota_concurrency_expiry_and_restart():
    subject = str(uuid4())
    def attempt(_):
        return budget.reserve("export", subject, 3)
    with ThreadPoolExecutor(6) as workers:
        assert sum(workers.map(attempt, range(12))) == 3
    budget._pool.dispose()
    assert attempt(None) is False
    assert budget.reserve("history", subject, 3)
    assert budget.reserve("vision", subject, 1, daily=True)
    assert not budget.reserve("vision", subject, 1, daily=True)
    with budget._pool.begin() as conn:
        key = uuid4().hex * 2
        conn.execute(text("INSERT INTO request_budget VALUES "
                          "(:key, ARRAY[now()-interval '61 seconds'], now()-interval '1 second')"),
                     {"key": key})
        assert conn.scalar(text("SELECT public.reserve_request(:key,1,false)"), {"key": key})
        assert not conn.scalar(text("SELECT public.reserve_request(:key,1,false)"), {"key": key})


@pytest.mark.asyncio
async def test_unavailable_shared_budget_fails_closed(monkeypatch):
    monkeypatch.setattr(settings, "app_env", "production")
    monkeypatch.setattr(budget, "reserve", lambda *args, **kw: None)
    with pytest.raises(HTTPException) as exc:
        await rate_limit.limit_history(SimpleNamespace(user_id="fixture"))
    assert exc.value.status_code == 503
    assert not vision_privacy.DailyBudget().reserve(10)


@pytest.mark.asyncio
async def test_export_capacity_released_after_error(monkeypatch):
    user = SimpleNamespace(user_id="test")
    monkeypatch.setattr(rate_limit, "export_limiter", rate_limit.InMemoryRateLimiter(2))
    slot = rate_limit.limit_export(user)
    await anext(slot)
    try:
        with pytest.raises(HTTPException) as busy:
            await anext(rate_limit.limit_export(user))
        assert busy.value.status_code == 503
    finally:
        await slot.aclose()
    with pytest.raises(HTTPException) as throttle:
        await anext(rate_limit.limit_export(user))
    assert throttle.value.status_code == 429
    assert rate_limit.render_slot.acquire(blocking=False)
    rate_limit.render_slot.release()


def test_cache_bound_and_duplicate_cleanup(monkeypatch):
    image_store.clear_image_store()
    monkeypatch.setattr(image_store, "MAX_CACHE_BYTES", 6)
    try:
        for key in ("first", "second", "third"):
            image_store.store_capture_image(key, "shared", b"abc")
        assert image_store.get_image_metadata("first") is None
        image_store.remove_capture_image("second")
        assert image_store.get_image_by_hash("shared") == b"abc"
        image_store.store_capture_image("third", "other", b"xyz")
        assert image_store.get_image_by_hash("shared") is None
        image_store.remove_capture_image("third")
        assert image_store.get_image_by_hash("other") is None
        assert image_store._cache_bytes == 0
    finally:
        image_store.clear_image_store()


def test_api_headers_and_preflight(monkeypatch):
    client = TestClient(app, base_url="https://testserver")
    headers = {"Origin": settings.cors_origins[0], "Access-Control-Request-Method": "PATCH",
               "Access-Control-Request-Headers": "authorization,content-type"}
    path = "/api/inspections/sample/context"
    assert client.options(path, headers=headers).status_code == 200
    for key, value in [("Origin", "https://invalid.example"), ("Access-Control-Request-Method", "DELETE"),
                       ("Access-Control-Request-Headers", "X-Unapproved")]:
        assert client.options(path, headers={**headers, key: value}).status_code == 400
    monkeypatch.setattr(settings, "app_env", "production")
    response = client.get("/missing")
    assert response.headers["x-content-type-options"] == "nosniff"
    assert response.headers["x-frame-options"] == "DENY"
    assert response.headers["referrer-policy"] == "no-referrer"
    assert "frame-ancestors" in response.headers["content-security-policy"]
    assert "max-age" in response.headers["strict-transport-security"]


def test_contract_bounds():
    with pytest.raises(ValidationError):
        LoginRequest(username="x"*256, password="test")
    with pytest.raises(ValidationError):
        CaseExportRequest(complaint_draft="", unapproved=True)
