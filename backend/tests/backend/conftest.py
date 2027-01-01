"""Keep independent API tests from sharing process-local rate windows."""
import pytest


@pytest.fixture(autouse=True)
def isolated_request_windows(monkeypatch):
    from app.core import rate_limit

    for limiter in (rate_limit.ocr_rate_limiter, rate_limit.login_limiter, rate_limit.registration_limiter,
                    rate_limit.history_limiter, rate_limit.export_limiter):
        monkeypatch.setattr(limiter, "_history", type(limiter._history)())


@pytest.fixture
def approved_vision_mock(monkeypatch):
    """Authorize only isolated transport tests with a fresh process budget."""
    from app.core.config import settings
    from app.services import vision_privacy

    monkeypatch.setattr(settings, "gemini_processing_approved", True)
    monkeypatch.setattr(settings, "gemini_daily_request_limit", 5)
    monkeypatch.setattr(vision_privacy, "budget", vision_privacy.DailyBudget())


@pytest.fixture
def sample_image():
    from io import BytesIO
    from PIL import Image

    def render(fmt):
        stream = BytesIO()
        Image.new("RGB", (64, 48), "white").save(stream, fmt)
        return stream.getvalue()
    return render
