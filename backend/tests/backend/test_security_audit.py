"""Run against a migrated disposable PostgreSQL database."""
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError

from app.core import audit
from app.core.security import hash_password
from app.db.session import SessionLocal
from app.main import app
from app.models.audit import AuditEvent
from app.models.user import UserModel
from app.repositories.user_repository import UserRepository


@pytest.fixture
def officer():
    secret = uuid4().hex
    name = "audit_" + uuid4().hex[:10]
    with SessionLocal() as db:
        user = UserRepository.create_user(db, name, name + "@example.org",
                                          hash_password(secret), "Test Operator", "ADMIN")
        try:
            yield db, user, {"username": name, "password": secret}
        finally:
            db.rollback()
            db.delete(user)
            db.commit()


def test_auth_and_admin_chain(officer, caplog):
    db, admin, credentials = officer
    client = TestClient(app)
    spoof = str(uuid4())
    denied = client.post("/api/auth/login", json=dict(credentials, password=spoof),
                         headers={"X-Request-ID": spoof})
    assert denied.status_code == 401 and denied.headers["x-request-id"] != spoof
    login = client.post("/api/auth/login", json=credentials)
    token = login.json()["access_token"]
    headers = {"Authorization": "Bearer " + token}
    body = dict(credentials, username="new" + uuid4().hex[:10],
                full_name="New Officer", email=uuid4().hex + "@example.org")
    created = client.post("/api/auth/register", json=body, headers=headers)
    assert created.status_code == 201
    uid = created.json()["user_id"]
    try:
        logout = client.post("/api/auth/logout", headers=headers)
        assert logout.status_code == 204
        records = [db.get(AuditEvent, r.headers["x-request-id"])
                   for r in (denied, login, created, logout)]
        assert [(r.operation, r.outcome) for r in records] == [
            ("login", "denied"), ("login", "success"), ("register", "success"), ("logout", "success")]
        assert records[0].actor_id is None and records[0].http_status == 401
        assert records[2].object_id == uid
        assert all(r.actor_id == admin.user_id and r.occurred_at and r.principal for r in records[1:])
        for value in [spoof, token, *credentials.values(), body["email"]]:
            assert value not in str([vars(r) for r in records]) + caplog.text
    finally:
        db.delete(db.get(UserModel, uid))
        db.commit()


def test_write_rollback_and_no_unaudited_token(officer, monkeypatch, caplog):
    db, _, credentials = officer
    client = TestClient(app)
    token = client.post("/api/auth/login", json=credentials).json()["access_token"]
    name = "lost" + uuid4().hex[:12]

    def unavailable(*args, **kwargs):
        raise RuntimeError("private-diagnostic-sentinel")

    monkeypatch.setattr(audit._Event, "statement", unavailable)
    res = client.post("/api/auth/register", headers={"Authorization": "Bearer " + token},
                      json=dict(credentials, username=name, full_name="Rollback Test",
                                email=name + "@example.org"))
    assert res.status_code >= 500 and UserRepository.get_by_username(db, name) is None
    res = client.post("/api/auth/login", json=credentials)
    assert res.status_code == 503 and "access_token" not in res.text
    assert "security.audit_unavailable" in caplog.text
    assert "private-diagnostic-sentinel" not in caplog.text + res.text


@pytest.mark.parametrize("sql", ["UPDATE security_events SET outcome='failed' WHERE false",
                                 "DELETE FROM security_events WHERE false"])
def test_event_guard(sql):
    with SessionLocal() as db, pytest.raises(DBAPIError, match="append only"):
        db.execute(text(sql))


def test_audit_operation_coverage():
    from app.api.routes import auth, inspections, rag
    for router in (auth.router, inspections.router, rag.router):
        for route in router.routes:
            if "POST" in route.methods or "PATCH" in route.methods or "PUT" in route.methods:
                if route.endpoint is not rag.explain_finding:
                    assert route.endpoint.__name__ in audit._operations


def test_monitor_outages_and_thresholds():
    from security_monitor import check
    from unittest.mock import MagicMock

    engine = MagicMock()
    conn = engine.connect.return_value.__enter__.return_value
    conn.scalar.return_value = False
    storage = MagicMock()
    storage.bucket_exists.return_value = True

    def probe():
        return check(engine, storage, "synthetic", failures=3, exports=4)

    for counts, expected in [((1, 2, 0), False), ((3, 0, 0), True), ((0, 4, 0), True),
                             ((0, 0, 1), True)]:
        conn.execute.return_value.one.return_value = counts
        assert probe()[1] is expected
    conn.execute.side_effect = RuntimeError("database connection details")
    storage.bucket_exists.side_effect = RuntimeError("sensitive bucket details")
    assert probe() == ({"database": False, "bucket": False}, True)
