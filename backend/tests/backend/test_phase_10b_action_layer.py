import io
import hashlib
from PIL import Image
from app.services.storage_adapter import default_storage_adapter
from app.models.inspection import CaptureModel
import uuid
import zipfile
import json
from copy import deepcopy
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.main import app
from app.db.session import SessionLocal
from app.core.security import hash_password, create_access_token
from app.models.user import UserModel
from app.models.inspection import InspectionModel, ReportSnapshotModel
from app.repositories.user_repository import UserRepository
from app.repositories.inspection_repository import InspectionRepository
from app.services.report_service import generate_inspection_report
from app.schemas.compliance import LegalStatus, RuleEvaluationResult
from app.api.routes.inspections import _default_plan

client = TestClient(app)

@pytest.fixture
def db():
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()

@pytest.fixture
def test_users(db: Session):
    # Setup test users
    for uname in ["ins_10b_alpha", "ins_10b_beta", "adm_10b"]:
        u = UserRepository.get_by_username(db, uname)
        if u:
            db.delete(u)
    db.commit()

    user_alpha = UserRepository.create_user(
        db=db,
        username="ins_10b_alpha",
        email="alpha10b@drishti.local",
        password_hash=hash_password("Pass123!"),
        full_name="Inspector Alpha",
        role="INSPECTOR"
    )
    user_beta = UserRepository.create_user(
        db=db,
        username="ins_10b_beta",
        email="beta10b@drishti.local",
        password_hash=hash_password("Pass123!"),
        full_name="Inspector Beta",
        role="INSPECTOR"
    )
    user_admin = UserRepository.create_user(
        db=db,
        username="adm_10b",
        email="admin10b@drishti.local",
        password_hash=hash_password("Pass123!"),
        full_name="Admin Admin",
        role="ADMIN"
    )
    db.commit()
    yield user_alpha, user_beta, user_admin

    # Cleanup
    for u in [user_alpha, user_beta, user_admin]:
        db.delete(db.query(UserModel).get(u.user_id))
    db.commit()

@pytest.fixture
def test_inspections(db: Session, test_users):
    user_alpha, user_beta, _ = test_users

    # 1. Finalized session for Alpha
    ins_alpha_final = InspectionModel(
        inspection_id=str(uuid.uuid4()),
        reference_date="2026-08-27",
        product_category="GENERIC_RETAIL_PACKAGE",
        capture_plan_id="plan_software_1",
        capture_status="COMPLETE_EVIDENCE_CAPTURE",
        evidence_sufficiency="SUFFICIENT_FOR_ABSENCE_EVALUATION",
        lifecycle_status="FINALIZED",
        created_by_user_id=user_alpha.user_id
    )
    db.add(ins_alpha_final)
    # Historical frozen row fixture with an actual durable original.
    stream = io.BytesIO()
    Image.new("RGB", (240, 160), "white").save(stream, "JPEG")
    raw = stream.getvalue()
    capture_id = str(uuid.uuid4())
    key = f"inspections/{ins_alpha_final.inspection_id}/captures/{capture_id}/source"
    digest = hashlib.sha256(raw).hexdigest()
    assert default_storage_adapter.store(key, digest, raw)
    ins_alpha_final.captures.append(CaptureModel(
        capture_id=capture_id, view_id="FRONT", image_sha256=digest, object_key=key,
    ))

    # 2. Draft session for Alpha
    ins_alpha_draft = InspectionModel(
        inspection_id=str(uuid.uuid4()),
        reference_date="2026-08-27",
        product_category="GENERIC_RETAIL_PACKAGE",
        capture_plan_id="plan_software_1",
        capture_status="INCOMPLETE_INSPECTION",
        evidence_sufficiency="INSUFFICIENT_FOR_ABSENCE_EVALUATION",
        lifecycle_status="DRAFT",
        created_by_user_id=user_alpha.user_id
    )
    db.add(ins_alpha_draft)
    db.commit()

    # Stage 1.5 finalized cases must carry the immutable snapshot created at
    # officer-approved finalization; they may never regenerate one later.
    finalized_session = InspectionRepository.inspection_model_to_domain(ins_alpha_final)
    finalized_session.rule_evaluations = [RuleEvaluationResult(
        rule_id="MRP_DECLARATION_PRESENCE",
        rule_version="1.0",
        field="MRP",
        status=LegalStatus.FAIL,
        reason="Deterministic test failure",
        evaluated_value="Observed test evidence",
        reference_date=finalized_session.reference_date,
        source_reference="Legal Metrology (Packaged Commodities) Rules, 2011 — Rule 6",
    )]
    finalized_snapshot = generate_inspection_report(finalized_session, _default_plan)
    db.add(InspectionRepository._report_model(finalized_snapshot))
    db.commit()

    yield ins_alpha_final, ins_alpha_draft

    # Cleanup
    default_storage_adapter.delete(key)
    for ins in [ins_alpha_final, ins_alpha_draft]:
        db.delete(db.query(InspectionModel).get(ins.inspection_id))
    db.commit()


def test_01_unauthenticated_case_access_blocked(test_inspections):
    ins_alpha_final, _ = test_inspections
    res = client.post(
        f"/api/inspections/{ins_alpha_final.inspection_id}/evidence_package",
        json={"complaint_draft": "Some draft content", "officer_notes": "Some notes"}
    )
    assert res.status_code == 401


def test_02_cross_inspector_case_access_blocked(test_users, test_inspections):
    _, user_beta, _ = test_users
    ins_alpha_final, _ = test_inspections
    token = create_access_token(user_id=user_beta.user_id, role=user_beta.role, username=user_beta.username)
    
    res = client.post(
        f"/api/inspections/{ins_alpha_final.inspection_id}/evidence_package",
        headers={"Authorization": f"Bearer {token}"},
        json={"complaint_draft": "Some draft content", "officer_notes": "Some notes"}
    )
    assert res.status_code == 404
    from app.models.audit import AuditEvent
    with SessionLocal() as audit_db:
        event = audit_db.get(AuditEvent, res.headers["x-request-id"])
        assert event.actor_id == user_beta.user_id and event.object_id is None
        assert event.outcome == "denied" and event.http_status == 404



def test_03_admin_case_access_allowed(test_users, test_inspections):
    _, _, user_admin = test_users
    ins_alpha_final, _ = test_inspections
    token = create_access_token(user_id=user_admin.user_id, role=user_admin.role, username=user_admin.username)
    
    res = client.post(
        f"/api/inspections/{ins_alpha_final.inspection_id}/evidence_package",
        headers={"Authorization": f"Bearer {token}"},
        json={"complaint_draft": "Some draft content", "officer_notes": "Some notes"}
    )
    assert res.status_code == 200
    assert res.headers["content-type"] == "application/zip"


def test_04_draft_session_evidence_package_blocked(test_users, test_inspections):
    user_alpha, _, _ = test_users
    _, ins_alpha_draft = test_inspections
    token = create_access_token(user_id=user_alpha.user_id, role=user_alpha.role, username=user_alpha.username)
    
    res = client.post(
        f"/api/inspections/{ins_alpha_draft.inspection_id}/evidence_package",
        headers={"Authorization": f"Bearer {token}"},
        json={"complaint_draft": "Some draft", "officer_notes": "Some notes"}
    )
    assert res.status_code == 400
    assert "finalized" in res.json()["detail"].lower()


def test_05_evidence_package_contents_correct(db, test_users, test_inspections):
    user_alpha, _, _ = test_users
    ins_alpha_final, _ = test_inspections
    token = create_access_token(user_id=user_alpha.user_id, role=user_alpha.role, username=user_alpha.username)
    stored_snapshot = (
        db.query(ReportSnapshotModel)
        .filter(ReportSnapshotModel.inspection_id == ins_alpha_final.inspection_id)
        .one()
    )
    frozen_payload = deepcopy(stored_snapshot.snapshot_payload)
    
    res = client.post(
        f"/api/inspections/{ins_alpha_final.inspection_id}/evidence_package",
        headers={"Authorization": f"Bearer {token}"},
        json={"complaint_draft": "TEST DRAFT CONTENT", "officer_notes": "TEST OFFICER NOTES"}
    )
    assert res.status_code == 200
    from app.models.audit import AuditEvent
    event = db.get(AuditEvent, res.headers["x-request-id"])
    assert event.operation == "export_evidence_package" and event.http_status == 200
    assert event.object_id == ins_alpha_final.inspection_id and event.actor_id == user_alpha.user_id
    assert event.revision == ins_alpha_final.updated_at.isoformat()
    assert "TEST DRAFT CONTENT" not in str(vars(event))
    zip_bytes = res.content
    
    # Read zip contents in-memory
    with zipfile.ZipFile(io.BytesIO(zip_bytes)) as zf:
        namelist = zf.namelist()
        assert "case_details.txt" in namelist
        assert "complaint_draft.txt" in namelist
        assert "officer_notes.txt" in namelist
        assert "manifest.json" in namelist
        
        # Verify contents
        assert zf.read("complaint_draft.txt").decode("utf-8") == "TEST DRAFT CONTENT"
        assert zf.read("officer_notes.txt").decode("utf-8") == "TEST OFFICER NOTES"
        manifest = json.loads(zf.read("manifest.json").decode("utf-8"))
        summary = manifest["completeness"]
        assert summary["complete"] and summary["expected_originals"] == summary["verified_originals"] == 1
        assert len(summary["artifacts"]) == 3
        for artifact in summary["artifacts"]:
            assert hashlib.sha256(zf.read(artifact["path"])).hexdigest() == artifact["sha256"]
        assert len(manifest["findings"]["confirmed_deterministic_fail_findings"]) == 1
        assert manifest["deterministic_escalation_summary"]["confirmed_fail_count"] == 1
        assert manifest["officer_material"]["officer_complaint_draft"] == "TEST DRAFT CONTENT"
        assert manifest["external_submission"]["submitted_by_drishti"] is False

    db.expire_all()
    persisted_snapshot = (
        db.query(ReportSnapshotModel)
        .filter(ReportSnapshotModel.inspection_id == ins_alpha_final.inspection_id)
        .one()
    )
    assert persisted_snapshot.snapshot_payload == frozen_payload


def test_audit_outage_blocks_download_and_redacts_failure(test_users, test_inspections, monkeypatch, caplog):
    from app.core import audit

    def unavailable(*args):
        raise RuntimeError("sensitive-audit-error")

    monkeypatch.setattr(audit, "_append", unavailable)
    alpha = test_users[0]
    token = create_access_token(user_id=alpha.user_id, role=alpha.role, username=alpha.username)
    res = client.post(f"/api/inspections/{test_inspections[0].inspection_id}/evidence_package",
                      headers={"Authorization": f"Bearer {token}"}, json={"officer_notes": "private-note", "complaint_draft": "synthetic draft"})
    assert res.status_code == 503 and res.json()["error"]["code"] == "AUDIT_UNAVAILABLE"
    assert "content-disposition" not in res.headers
    assert "private-note" not in caplog.text and "sensitive-audit-error" not in caplog.text


def test_06_existing_report_downloads_still_work(test_users, test_inspections):
    user_alpha, _, _ = test_users
    ins_alpha_final, _ = test_inspections
    token = create_access_token(user_id=user_alpha.user_id, role=user_alpha.role, username=user_alpha.username)
    
    pdf_res = client.get(
        f"/api/inspections/{ins_alpha_final.inspection_id}/report.pdf",
        headers={"Authorization": f"Bearer {token}"}
    )
    assert pdf_res.status_code == 200
    assert pdf_res.headers["content-type"] == "application/pdf"

    docx_res = client.get(
        f"/api/inspections/{ins_alpha_final.inspection_id}/report.docx",
        headers={"Authorization": f"Bearer {token}"}
    )
    assert docx_res.status_code == 200
    assert docx_res.headers["content-type"] == "application/vnd.openxmlformats-officedocument.wordprocessingml.document"


@pytest.mark.parametrize("fault,expected", [("missing", 503), ("tampered", 409), ("pdf", 503), ("docx", 503)])
def test_incomplete_export_never_releases_zip(test_inspections, test_users, monkeypatch, fault, expected):
    from app.api.routes import inspections
    user = test_users[0]
    case = test_inspections[0]
    token = create_access_token(user.user_id, user.role, user.username)
    if fault == "missing":
        # The cache still contains the original. Release requires the durable copy.
        default_storage_adapter._get_client().remove_object(
            default_storage_adapter.bucket_name, case.captures[0].object_key)
    elif fault == "tampered":
        monkeypatch.setattr(default_storage_adapter, "retrieve_durable", lambda key: b"wrong")
    else:
        def fail(report):
            raise RuntimeError("internal diagnostic sentinel")
        monkeypatch.setattr(inspections, f"generate_{fault}_report", fail)
    response = client.post(f"/api/inspections/{case.inspection_id}/evidence_package",
                           headers={"Authorization": f"Bearer {token}"}, json={"complaint_draft": "test", "officer_notes": ""})
    assert response.status_code == expected
    assert response.headers["content-type"] == "application/json"
    assert "sentinel" not in response.text


def test_owner_admin_file_matrix_and_no_direct_frozen_writes(db, test_inspections, test_users):
    from fastapi import HTTPException
    case = test_inspections[0]
    path = f"/api/inspections/{case.inspection_id}"
    for user, expected in zip(test_users, (200, 404, 200)):
        headers = {"Authorization": "Bearer " + create_access_token(user.user_id, user.role, user.username)}
        for suffix in ("", "/workflow", "/related", "/report", "/report.pdf", "/report.docx",
                       f"/captures/{case.captures[0].capture_id}/image"):
            assert client.get(path + suffix, headers=headers).status_code == expected, suffix
    session = InspectionRepository.inspection_model_to_domain(case)
    with pytest.raises(HTTPException) as blocked:
        InspectionRepository.save_report_snapshot(db, session.report_snapshot)
    assert blocked.value.status_code == 409
    with pytest.raises(HTTPException) as blocked:
        InspectionRepository.add_capture(db, case.inspection_id, session.captures[0])
    assert blocked.value.status_code == 409
    assert len(case.report_snapshots) == len(case.captures) == 1


def test_release_requires_revision_after_authorization(test_inspections, test_users, monkeypatch):
    from app.core.config import settings
    monkeypatch.setattr(settings, "app_env", "production")
    case = test_inspections[1]
    path = f"/api/inspections/{case.inspection_id}"
    def auth(user):
        return {"Authorization": "Bearer " + create_access_token(user.user_id, user.role, user.username)}
    headers = auth(test_users[0])
    revision = client.get(path, headers=headers).json()["revision"]
    def edit(actor, **params):
        return client.patch(path + "/context", headers=actor, params=params, json={"product_origin": "DOMESTIC"})
    assert edit(auth(test_users[1])).status_code == 404
    assert edit(headers).status_code == 428
    assert edit(headers, expected_revision=revision).status_code == 200
    assert edit(headers, expected_revision=revision).status_code == 409


def test_empty_or_swapped_snapshot_not_released(db, test_inspections, test_users):
    case = test_inspections[0]
    actor = test_users[0]
    headers = {"Authorization": "Bearer " + create_access_token(actor.user_id, actor.role, actor.username)}
    path = f"/api/inspections/{case.inspection_id}/report"
    row = case.report_snapshots[0]
    swapped = deepcopy(row.snapshot_payload)
    swapped["metadata"]["inspection_id"] = test_inspections[1].inspection_id
    for payload in (swapped, {}):
        row.snapshot_payload = payload
        db.commit()
        assert client.get(path, headers=headers).status_code == 409
        assert client.get(path + ".pdf", headers=headers).status_code == 409


def test_competing_context_edits_have_one_winner(test_inspections, db):
    from concurrent.futures import ThreadPoolExecutor
    from threading import Barrier
    from fastapi import HTTPException
    case = test_inspections[1]
    key = case.inspection_id
    gate = Barrier(2, timeout=15)

    def edit(origin):
        with SessionLocal() as worker:
            session = InspectionRepository.inspection_model_to_domain(
                InspectionRepository.get_inspection(worker, key))
            session.product_origin = origin
            gate.wait()
            try:
                InspectionRepository.update_inspection_state(worker, session)
                return 200, origin
            except HTTPException as err:
                return err.status_code, origin

    with ThreadPoolExecutor(max_workers=2) as pool:
        outcomes = sorted(pool.map(edit, ["DOMESTIC", "IMPORTED"]))
    assert [code for code, _ in outcomes] == [200, 409]
    db.refresh(case)
    assert case.product_origin == outcomes[0][1]


def test_missing_revision_and_changed_owner_rejected_under_lock(db, test_inspections, test_users):
    from fastapi import HTTPException
    case = test_inspections[1]
    session = InspectionRepository.inspection_model_to_domain(case)
    session.revision = None
    with pytest.raises(HTTPException) as error:
        InspectionRepository.update_inspection_state(db, session)
    assert error.value.status_code == 409
    session.revision = case.updated_at.isoformat()
    session.created_by_user_id = test_users[1].user_id
    with pytest.raises(HTTPException) as error:
        InspectionRepository.update_inspection_state(db, session)
    assert error.value.status_code == 409
    assert case.created_by_user_id == test_users[0].user_id


def test_unowned_case_admin_only(db, test_inspections, test_users):
    case = test_inspections[0]
    case.created_by_user_id = None
    db.commit()
    for actor, expected in zip(test_users, (404, 404, 200)):
        headers = {"Authorization": "Bearer " + create_access_token(actor.user_id, actor.role, actor.username)}
        for suffix in ("", "/report", "/report.pdf", "/report.docx", f"/captures/{case.captures[0].capture_id}/image"):
            assert client.get(f"/api/inspections/{case.inspection_id}" + suffix, headers=headers).status_code == expected
