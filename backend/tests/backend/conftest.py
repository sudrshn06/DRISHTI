"""Keep independent API tests from sharing process-local rate windows."""
import pytest


@pytest.fixture(autouse=True)
def isolated_request_windows(monkeypatch):
    from app.core import rate_limit

    for limiter in (rate_limit.ocr_rate_limiter, rate_limit.login_limiter, rate_limit.registration_limiter):
        monkeypatch.setattr(limiter, "_history", type(limiter._history)())
