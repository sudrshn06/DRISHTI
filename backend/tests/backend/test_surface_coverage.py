import numpy as np
import pytest

from app.api.routes.inspections import _default_plan
from app.schemas.inspection import CaptureRecord
from app.schemas.ocr import FieldCandidate, OcrLine
from app.services.inspection_service import evaluate_completeness, evaluate_evidence_sufficiency
from app.services.visual_assessment_service import assess_capture_visuals, _region_metrics


def test_additional_surfaces_never_replace_required_views_or_enable_absence():
    views = {v.view_id for v in _default_plan.views if not v.required}
    assert {"SEAM", "WRAP", "INSERT", "TAG", "COMPONENT", "SIDE_LEFT", "SIDE_RIGHT", "TOP", "BOTTOM"} <= views
    captures = [CaptureRecord(view_id=v, capture_id=v) for v in sorted(views)]
    captures.append(CaptureRecord(view_id="FRONT", capture_id="f"))
    assert evaluate_completeness(_default_plan, captures) == "INCOMPLETE_INSPECTION"
    captures.append(CaptureRecord(view_id="BACK", capture_id="b"))
    assert evaluate_completeness(_default_plan, captures) == "COMPLETE_EVIDENCE_CAPTURE"
    assert evaluate_evidence_sufficiency(_default_plan, captures) == "INSUFFICIENT_FOR_ABSENCE_EVALUATION"


@pytest.mark.parametrize("level", [8, 125, 250])
def test_local_contrast_does_not_change_observation_status(level):
    image = np.zeros((200, 400, 3), np.uint8)
    image[50:101, 50:251] = level
    original = image.copy()
    args = dict(capture_id="sample", view_id="WRAP", image_width=400, image_height=200,
                ocr_lines=[OcrLine(text="MRP Rs 31", confidence=.95,
                                   polygon=[[50,50],[250,50],[250,100],[50,100]])],
                field_candidates=[FieldCandidate(field="MRP", status="DETECTED", evidence_ids=["id"])],
                evidence_map={"0":"id"})
    before = assess_capture_visuals(**args)
    after = assess_capture_visuals(**args, source_image=image)
    signal = after.assessments[0].readability
    assert signal.quality_metrics["region_p05"] == level
    assert signal.quality_metrics["region_min_luma_span"] == 0
    assert any("Low local contrast" in text for text in signal.readability_reasons)
    assert [f.status for f in before.findings] == [f.status for f in after.findings]
    assert np.array_equal(image, original)
    mismatch = assess_capture_visuals(**args, source_image=image[:100])
    assert "region_min_luma_span" not in mismatch.assessments[0].readability.quality_metrics


def test_invalid_or_tiny_geometry_has_no_photometric_evidence():
    image = np.zeros((100,100), np.uint8)
    for polygon in ([], [[0,0],[1,0],[1,1],[0,1]], [[-2,0],[80,0],[80,80],[0,80]]):
        assert _region_metrics(image, polygon) is None
