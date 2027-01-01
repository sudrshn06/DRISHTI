from datetime import date
from uuid import uuid4

import pytest
from argon2 import PasswordHasher
from fastapi import HTTPException
from fastapi.routing import APIRoute
from fastapi.testclient import TestClient

from app.api.deps import get_current_user, get_authorized_inspection
from app.core.security import hash_password, password_needs_rehash, verify_password
from app.db.session import SessionLocal
from app.main import app
from app.services import rag_ingestion_service as corpus
from app.services.rag_retrieval_service import retrieve_regulatory_chunks


def test_hash_policy_detection_does_not_replace_credentials():
    sample = uuid4().hex
    current = hash_password(sample)
    previous = PasswordHasher(time_cost=1).hash(sample)
    assert not password_needs_rehash(current)
    assert password_needs_rehash(previous)
    assert verify_password(sample, previous)
    assert not verify_password(uuid4().hex, current)


def test_api_inventory():
    def guarded(dep):
        return dep.call in (get_current_user, get_authorized_inspection) or any(
            guarded(child) for child in dep.dependencies)
    public = {(method, route.path) for route in app.routes if isinstance(route, APIRoute)
              and not guarded(route.dependant) for method in route.methods}
    assert public == {("GET", "/api/health"), ("POST", "/api/auth/login")}
    assert TestClient(app).get("/api/inspections/plans/active").status_code == 401


def test_unreviewed_source_rejected_before_write(monkeypatch):
    assert corpus.corpus_digest(list(reversed(corpus.APPROVED_CORPUS))) == corpus.CORPUS_SHA256
    monkeypatch.setattr(corpus, "APPROVED_CORPUS", corpus.APPROVED_CORPUS[:-1])
    with pytest.raises(RuntimeError, match="checksum"):
        corpus.seed_approved_corpus(None)


def test_stored_drift_blocks_help_and_rollback_restores():
    with SessionLocal() as db:
        corpus.seed_approved_corpus(db)
        row = corpus.verified_chunks(db)[0]
        row.official_source = "unapproved synthetic source"
        db.flush()
        with pytest.raises(HTTPException) as err:
            retrieve_regulatory_chunks(db, "quantity", "LEGAL_METROLOGY", date.today())
        assert err.value.status_code == 503
        db.rollback()
        assert len(corpus.verified_chunks(db)) == len(corpus.APPROVED_CORPUS)
