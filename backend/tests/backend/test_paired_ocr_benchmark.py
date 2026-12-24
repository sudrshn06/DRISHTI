import json
from copy import deepcopy
from hashlib import sha256

import pytest

from benchmark.compare_ocr import ROOT, RULES, cases, evaluate, metrics, score_observations, summarize
from app.schemas.ocr import OcrLine


def test_annotations_are_unique_and_in_source_coordinates():
    names = set()
    for name, image, truth in cases():
        assert name not in names
        names.add(name)
        assert set(truth) == set(RULES)
        h, w = image.shape[:2]
        for value, status, rect in truth.values():
            assert status in {"PASS", "FAIL", "REVIEW_REQUIRED", "NOT_APPLICABLE"}
            if value is not None:
                x, y, right, bottom = rect
                assert 0 <= x < right < w and 0 <= y < bottom < h
    assert len(names) >= 50


def test_clean_transcripts_match_rule_expectations_before_ocr():
    for label in json.loads((ROOT / "labels.json").read_text(encoding="utf-8"))["labels"]:
        lines = [
            OcrLine(text=text, confidence=.99, polygon=[[0,y],[600,y],[600,y+40],[0,y+40]])
            for y, (text, _, _) in zip((10, 130), label, strict=True)
        ]
        actual = evaluate(lines, "a"*64)
        for field, (_, value, status) in zip(RULES, label, strict=True):
            assert (actual[field]["value"], actual[field]["status"]) == (value, status)


def test_rule_and_box_linkage_from_extracted_text():
    lines = [
        OcrLine(text=text, confidence=.99, polygon=[[0,y],[200,y],[200,y+30],[0,y+30]])
        for text, y in [("MRP Rs 83 plus GST", 0), ("Net Weight 230 g", 100)]
    ]
    actual = evaluate(lines, "a"*64)
    assert actual["MRP"] == dict(value=83, status="FAIL", boxes=[lines[0].polygon])
    assert actual["NET_QUANTITY"] == dict(value=[230, "g"], status="PASS", boxes=[lines[1].polygon])


def test_errors_abstentions_and_localization_have_independent_denominators():
    box = [[0,0],[10,0],[10,10],[0,10]]
    rows = [
        {"truth": {"MRP": [expected, truth, [0,0,10,10]]},
         "actual": {"MRP": dict(value=value, status=status, boxes=boxes)}}
        for expected, truth, value, status, boxes in [
            (15, "FAIL", 15, "PASS", [box]),
            (33, "PASS", 33, "FAIL", [[[20,0],[30,0],[30,10],[20,10]]]),
            (47, "FAIL", None, "REVIEW_REQUIRED", []),
            (50, "PASS", 51, "PASS", [box]),
            (None, "REVIEW_REQUIRED", None, "MISSING", []),
        ]
    ]
    result = metrics(rows, ["MRP"])
    assert result["exact"] == [2,4] and result["precision"] == [2,3]
    assert result["localized"] == [1,4]
    assert result["false_pass"] == result["false_fail"] == [1,3]
    assert result["review"] == result["missing"] == 1
    assert result["missed_fail"] == 2


def test_summary_requires_paired_images_and_tracks_timing():
    row = dict(mode="single", ms=12, retries=0, image_sha256="a"*64, name="sample",
               truth=next(cases())[2], actual=evaluate([], "a"*64))
    other = dict(deepcopy(row), mode="adaptive", ms=25, retries=1)
    assert summarize([row, other])["adaptive"]["median_ms"] == 25
    for bad in ([row], [row, row, other], [row, dict(other, image_sha256="b"*64)]):
        with pytest.raises(ValueError):
            summarize(bad)


def test_rescore_checks_complete_corpus_and_pixel_hashes(monkeypatch):
    sample = next(cases())
    monkeypatch.setattr("benchmark.compare_ocr.cases", lambda: iter([sample]))
    name, image, _ = sample
    digest = sha256(image.tobytes()).hexdigest()
    rows = [dict(name=name, image_sha256=digest, actual=evaluate([], digest),
                 retries=0, mode=mode, ms=9) for mode in ("single", "adaptive")]
    assert score_observations(rows)["adaptive"]["all"]["exact"] == [0, 1]
    with pytest.raises(ValueError, match="Incomplete corpus"):
        score_observations([])
    rows[0]["image_sha256"] = "0" * 64
    with pytest.raises(ValueError, match="Unrecognized image"):
        score_observations(rows)
