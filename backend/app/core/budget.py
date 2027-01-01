"""PostgreSQL-backed production admission across workers and restarts."""
import hashlib
import hmac
import logging

from sqlalchemy import create_engine, text
from app.core.config import settings

# Avoid waiting for a request connection while holding one for authorization.
_pool = create_engine(settings.database_url, pool_size=2, max_overflow=0,
                      pool_timeout=2, pool_pre_ping=True, hide_parameters=True)


def reserve(scope, identity, limit, *, daily=False):
    key = hmac.new(settings.jwt_secret_key.encode(), f"budget:{scope}:{identity}".encode(),
                   hashlib.sha256).hexdigest()
    try:
        with _pool.begin() as conn:
            conn.exec_driver_sql("SET LOCAL statement_timeout = '2s'")
            return conn.scalar(text("SELECT public.reserve_request(:key, :cap, :daily)"),
                               {"key": key, "cap": limit, "daily": daily})
    except Exception:
        logging.getLogger(__name__).error("security.budget_unavailable")
        return None
