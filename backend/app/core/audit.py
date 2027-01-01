"""Server-selected event metadata shared with FastAPI worker threads."""
from contextvars import ContextVar
from dataclasses import dataclass, field
import logging
from uuid import UUID, uuid4

from sqlalchemy import create_engine
from starlette.concurrency import run_in_threadpool
from starlette.responses import JSONResponse

from app.core.config import settings
from app.models.audit import AuditEvent

logger = logging.getLogger(__name__)
# Reads and denials can still hold the request connection at response start.
# Reserve bounded independent capacity so they cannot exhaust their own pool.
_sink = create_engine(settings.database_url, hide_parameters=True, pool_pre_ping=True,
                      pool_size=2, max_overflow=0, pool_timeout=3)
_operations = frozenset("""
    login logout register create_user list_users reindex_corpus
    create_inspection upload_capture confirm_inspection_package_information
    correct_inspection_declaration finalize_inspection dismiss_clarification
    update_inspection_context get_inspection get_related_inspections get_capture_image
    create_inspection_report get_inspection_report download_inspection_report_pdf
    download_inspection_report_docx export_evidence_package
""".split())


@dataclass
class _Event:
    scope: dict
    request_id: str = field(default_factory=lambda: str(uuid4()))
    actor_id: str | None = None
    object_id: str | None = None
    revision: str | None = None
    committed: bool = False

    @property
    def operation(self):
        name = getattr(self.scope.get("endpoint"), "__name__", None)
        return name if name in _operations else None

    def statement(self, status=None, operator=None):
        outcome = ("success" if status is None or status < 400 else
                   "denied" if status in (401, 403, 404, 429) else "failed")
        return AuditEvent.__table__.insert().inline().values(
            request_id=self.request_id, operation=operator or self.operation,
            actor_id=self.actor_id, object_id=self.object_id, revision=self.revision,
            outcome=outcome, http_status=status,
        )


_current = ContextVar("security_event", default=None)


def _id(value):
    try:
        return str(UUID(str(value)))
    except ValueError:
        return None


def authenticated(user_id):
    event = _current.get()
    if event:
        event.actor_id = _id(user_id)


def authorized(session):
    event = _current.get()
    if event:
        event.object_id = _id(session.inspection_id)
        event.revision = session.revision


def commit_change(db, object_id=None, revision=None, *, operator=None):
    """Persist the decision and business mutation together or neither."""
    event = _Event({}) if operator else _current.get()
    if event and (operator or event.operation):
        if object_id:
            event.object_id = _id(object_id)
        prior = event.revision
        try:
            event.revision = revision or prior
            db.execute(event.statement(operator=operator))
            db.commit()
        except Exception:
            event.revision = prior
            db.rollback()
            logger.error("security.change_commit_failed request_id=%s", event.request_id)
            raise
        event.committed = True
    else:
        db.commit()


def _append(event, status):
    with _sink.begin() as conn:
        conn.execute(event.statement(status))


async def audit_request(request, call_next):
    event = _Event(request.scope)
    token = _current.set(event)
    try:
        try:
            response = await call_next(request)
        except Exception:
            logger.error("security.request_failed request_id=%s", event.request_id)
            response = JSONResponse({"error": {"code": "INTERNAL_SERVER_ERROR",
                "message": "An unexpected error occurred."}}, status_code=500)
        if event.operation and not event.committed:
            try:
                await run_in_threadpool(_append, event, response.status_code)
            except Exception:
                logger.error("security.audit_unavailable request_id=%s", event.request_id)
                if response.status_code < 400:
                    response = JSONResponse({"error": {"code": "AUDIT_UNAVAILABLE",
                        "message": "Service temporarily unavailable."}}, status_code=503)
        response.headers["X-Request-ID"] = event.request_id
        return response
    finally:
        _current.reset(token)
