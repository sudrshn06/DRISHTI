"""Paired, offline OCR benchmark. No uploads, database writes or remote calls."""
import argparse
import json
from functools import partial
from hashlib import sha256
from pathlib import Path
from time import perf_counter
from unittest.mock import patch

import cv2
import numpy as np
from fastapi import HTTPException

from app.api.routes.inspections import _update_session_compliance
from app.schemas.inspection import CaptureRecord, InspectionSession
from app.services import ocr_engine as engine
from app.services.candidate_extractor import extract_candidates
from app.services.officer_review_service import rebuild_authoritative_candidates

ROOT = Path(__file__).parent
RULES = {"MRP": "MRP_TAX_WORDING_CONSISTENCY", "NET_QUANTITY": "NET_QUANTITY_UNIT_VALIDITY"}
VARIANTS = ("clean", "blur", "dim", "faded", "glare", "tilted")


def cases():
    data = json.loads((ROOT / "labels.json").read_text(encoding="utf-8"))
    for name, *truth in data["fixtures"]:
        path = ROOT.parent / "tests/fixtures/real_world" / name
        image = cv2.imread(str(path))
        if image is None:
            raise ValueError(f"Unreadable fixture: {name}")
        yield name, image, dict(zip(RULES, truth, strict=True))
    for i, label in enumerate(data["labels"]):
        for variant in VARIANTS:
            image = np.full((300, 1100), 255, np.uint8)
            truth = {}
            for y, field, (text, value, status) in zip((100, 225), RULES, label, strict=True):
                mask = np.zeros_like(image)
                cv2.putText(mask, text, (55, y), cv2.FONT_HERSHEY_SIMPLEX, 1.75, 255, 3, cv2.LINE_AA)
                if variant == "tilted":
                    mask = cv2.warpAffine(mask, cv2.getRotationMatrix2D((550, 150), 2, 1), (1100, 300))
                x, top, w, h = cv2.boundingRect(mask)
                truth[field] = [value, status, [x, top, x+w, top+h]]
                image[mask > 0] = 255 - mask[mask > 0]
            if variant == "blur":
                image = cv2.GaussianBlur(image, (25, 25), 5)
            elif variant == "dim":
                image = image // 6 + 10
            elif variant == "faded":
                image = image // 32 + 215
            elif variant == "glare":
                image[:, 245:295] = 255
            yield f"{variant}-{i}", cv2.cvtColor(image, cv2.COLOR_GRAY2BGR), truth


def recognize(image, mode):
    if mode == "single":
        work, sx, sy = engine._prepare_ocr_image(image)
        result = engine.get_ocr_model().ocr(work)
        return engine._recognized_lines(result, work.shape, sx, sy)
    try:
        return engine.analyze_image(image)
    except HTTPException as exc:
        if exc.detail["error"]["code"] != "NO_USABLE_TEXT_DETECTED":
            raise
        return []


def evaluate(lines, digest):
    evidence = {str(i): f"line-{i}" for i in range(len(lines))}
    candidates = extract_candidates(lines, evidence)
    capture = CaptureRecord(capture_id="sample", view_id="BACK", image_sha256=digest,
                            field_candidates=candidates, deterministic_field_candidates=candidates)
    session = InspectionSession(
        inspection_id="benchmark", reference_date="2026-08-28",
        product_category="GENERIC_RETAIL_PACKAGE", product_origin="DOMESTIC",
        regulatory_product_class="NON_FOOD", date_regulatory_regime="GENERAL",
        date_package_exemption="NONE", is_electronic="NON_ELECTRONIC",
        package_structure="SINGLE", alcohol_context="NON_ALCOHOLIC",
        capture_plan_id="plan_software_1", capture_status="INCOMPLETE_INSPECTION",
        evidence_sufficiency="INSUFFICIENT_FOR_ABSENCE_EVALUATION", captures=[capture],
    )
    rebuild_authoritative_candidates(session)
    _update_session_compliance(session)
    fields = {c.field: c.normalized_value for c in session.deterministic_aggregated_candidates}
    results = {r.rule_id: r for r in session.rule_evaluations}
    polygons = {evidence[str(i)]: line.polygon for i, line in enumerate(lines)}
    output = {}
    for field, rule in RULES.items():
        norm = fields.get(field)
        value = None
        if norm is not None:
            value = norm.amount if field == "MRP" else [norm.value, norm.unit.lower()]
        finding = results.get(rule)
        output[field] = dict(value=value, status=finding.status.value if finding else "MISSING",
                             boxes=[polygons[e] for e in finding.evidence_ids if e in polygons] if finding else [])
    return output


def run():
    # Standalone process only. Pin both modes to the same CPU thread budget.
    import paddleocr
    with patch.object(paddleocr, "PaddleOCR", partial(paddleocr.PaddleOCR, cpu_threads=1)):
        engine.get_ocr_model()
    recognize(next(cases())[1], "single")
    for i, (name, image, truth) in enumerate(cases()):
        digest = sha256(image.tobytes()).hexdigest()
        for mode in (("single", "adaptive") if i % 2 == 0 else ("adaptive", "single")):
            with patch.object(engine, "_enhance", wraps=engine._enhance) as enhance:
                start = perf_counter()
                lines = recognize(image, mode)
                ms = round((perf_counter() - start) * 1000, 2)
            yield dict(name=name, image_sha256=digest, mode=mode, ms=ms, retries=enhance.call_count,
                       actual=evaluate(lines, digest))


def iou(rect, polygon):
    x, y, right, bottom = rect
    target = np.float32([[x, y], [right, y], [right, bottom], [x, bottom]])
    evidence = np.float32(polygon)
    overlap, _ = cv2.intersectConvexConvex(target, evidence)
    return overlap / (cv2.contourArea(target) + cv2.contourArea(evidence) - overlap)


def metrics(rows, fields):
    pairs = [(row["truth"][key], row["actual"][key]) for row in rows for key in fields]
    positives = [(t, a) for t, a in pairs if t[0] is not None]
    exact = [(t, a) for t, a in positives if t[0] == a["value"]]
    hits = sum(any(iou(t[2], p) >= .5 for p in a["boxes"]) for t, a in exact)
    predicted = sum(a["value"] is not None for _, a in pairs)
    result = {
        "exact": [len(exact), len(positives)],
        "precision": [len(exact), predicted],
        "localized": [hits, len(positives)],
        "status_match": [sum(t[1] == a["status"] for t, a in pairs), len(pairs)],
        "review": sum(a["status"] == "REVIEW_REQUIRED" for _, a in pairs),
        "missing": sum(a["status"] == "MISSING" for _, a in pairs),
        "missed_fail": sum(t[1] == "FAIL" and a["status"] != "FAIL" for t, a in pairs),
    }
    for status in ("PASS", "FAIL"):
        negatives = [a for t, a in pairs if t[1] != status]
        result["false_" + status.lower()] = [sum(a["status"] == status for a in negatives), len(negatives)]
    return result


def score_observations(observations):
    """Allow corrected annotations to be scored only on identical source pixels."""
    expected = {name: (sha256(image.tobytes()).hexdigest(), truth) for name, image, truth in cases()}
    if {r["name"] for r in observations} != set(expected):
        raise ValueError("Incomplete corpus")
    rows = []
    for row in observations:
        digest, truth = expected[row["name"]]
        if row["image_sha256"] != digest or row["mode"] not in ("single", "adaptive"):
            raise ValueError("Unrecognized image or mode")
        rows.append(dict(row, truth=truth))
    return summarize(rows)


def summarize(rows):
    summary = {}
    baseline = None
    for mode in ("single", "adaptive"):
        subset = [row for row in rows if row["mode"] == mode]
        identities = {r["name"]: (r["image_sha256"], r["truth"]) for r in subset}
        if not subset or len(identities) != len(subset) or (baseline is not None and identities != baseline):
            raise ValueError("Incomplete, duplicate or mismatched benchmark pairs")
        baseline = identities
        times = [row["ms"] for row in subset]
        summary[mode] = {
            "images": len(times), "retries": sum(row["retries"] for row in subset),
            "median_ms": round(float(np.median(times)), 2),
            "p95_ms": round(float(np.percentile(times, 95)), 2),
            "all": metrics(subset, RULES),
            **{key: metrics(subset, [key]) for key in RULES},
            "by_condition": {
                key: metrics([row for row in subset if condition(row) == key], RULES)
                for key in sorted({condition(row) for row in subset})
            },
        }
    return summary


def condition(row):
    prefix = row["name"].split("-")[0]
    return prefix if prefix in VARIANTS else "fixtures"


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--rescore", action="store_true", help="Reuse measured observations without OCR")
    args = parser.parse_args()
    output = ROOT / "results/paired.jsonl"
    if args.rescore:
        rows = [json.loads(line) for line in output.read_text(encoding="utf-8").splitlines()]
    else:
        rows = list(run())
    summary = score_observations(rows)
    if not args.rescore:
        output.parent.mkdir(exist_ok=True)
        output.write_text("".join(json.dumps(r) + "\n" for r in rows), encoding="utf-8")
    print(json.dumps(summary, indent=2))
