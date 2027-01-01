"""Minimal append-only events. No FK cascade, payload or arbitrary message."""
from sqlalchemy import Column, DateTime, Index, Integer, String, func, text
from app.db.session import Base


class AuditEvent(Base):
    __tablename__ = "security_events"
    request_id = Column(String(36), primary_key=True)
    occurred_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())
    principal = Column(String(128), nullable=False, server_default=text("CURRENT_USER"))
    operation = Column(String(64), nullable=False)
    actor_id = Column(String(36))
    object_id = Column(String(36))
    revision = Column(String(48))
    outcome = Column(String(12), nullable=False)
    http_status = Column(Integer)
    __table_args__ = (
        Index("ix_security_events_time", occurred_at),
        Index("ix_security_events_object", object_id, occurred_at),
    )
