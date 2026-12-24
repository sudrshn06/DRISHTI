import logging
import os
import threading
from importlib.metadata import PackageNotFoundError, version
from typing import List

import cv2
import numpy as np
from fastapi import HTTPException, status
from app.schemas.ocr import OcrLine

logger = logging.getLogger(__name__)

# Keep construction lazy: importing the application must not allocate OCR models.
_ocr_model = None
_ocr_model_lock = threading.Lock()
_OCR_MAX_SIDE = 1800
_inference_lock = threading.Lock()
OCR_PREPROCESSING_CONFIG_ID = "drishti-ocr-preprocess-v2:max-side=1800:inter-area:adaptive-2pass"


def get_ocr_engine_version() -> str:
    """Return the installed provider version without constructing its models."""
    try:
        return version("paddleocr")
    except PackageNotFoundError:
        return "UNKNOWN"


def canonicalize_ocr_lines(lines: List[OcrLine]) -> List[OcrLine]:
    """Return a stable visual reading order independent of provider list order."""
    def line_key(line: OcrLine):
        xs = [point[0] for point in line.polygon] or [0.0]
        ys = [point[1] for point in line.polygon] or [0.0]
        return (
            round(min(ys), 4),
            round(min(xs), 4),
            round(max(ys), 4),
            round(max(xs), 4),
            line.text,
            line.polygon,
            -line.confidence,
        )

    return [line.model_copy(deep=True) for line in sorted(lines, key=line_key)]

def get_ocr_model():
    global _ocr_model
    if _ocr_model is None:
        with _ocr_model_lock:
            if _ocr_model is None:
                try:
                    os.environ["FLAGS_use_mkldnn"] = "0"
                    from paddleocr import PaddleOCR
                    # Configure PaddleOCR for Phase 1: CPU, English, minimal doc orientation processing
                    _ocr_model = PaddleOCR(
                        use_angle_cls=False,
                        lang="en",
                        device="cpu",
                        use_doc_orientation_classify=False,
                        use_doc_unwarping=False,
                        enable_mkldnn=False
                    )
                except Exception as e:
                    logger.error(f"Failed to initialize PaddleOCR: {e}", exc_info=True)
                    raise HTTPException(
                        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                        detail={"error": {"code": "OCR_PROCESSING_FAILED", "message": "OCR engine initialization failed."}}
                    )
    return _ocr_model


def _prepare_ocr_image(image: np.ndarray) -> tuple[np.ndarray, float, float]:
    """Return an isolated inference copy and coordinate scales to the source."""
    original_height, original_width = image.shape[:2]
    max_side = max(original_width, original_height)
    if max_side <= _OCR_MAX_SIDE:
        return image.copy(), 1.0, 1.0

    resize_ratio = _OCR_MAX_SIDE / max_side
    working_width = max(1, round(original_width * resize_ratio))
    working_height = max(1, round(original_height * resize_ratio))
    working_image = cv2.resize(
        image,
        (working_width, working_height),
        interpolation=cv2.INTER_AREA,
    )
    return (
        working_image,
        original_width / working_width,
        original_height / working_height,
    )

def _recognized_lines(result, image_shape, scale_x, scale_y):
    if not result or not result[0]:
        return []
    page = result[0]
    texts = page.get("rec_texts", [])
    scores = page.get("rec_scores", [])
    # Detection boxes include rejected text. Legacy detection-only results
    # are usable only when there is one box per recognition.
    polys = page.get("rec_polys", page.get("dt_polys", []))
    if any(items is None for items in (texts, scores, polys)) or not (
        len(texts) == len(scores) == len(polys)
    ):
        logger.warning("Discarding unaligned OCR arrays")
        return []

    height, width = image_shape[:2]
    lines = []
    for text, score, poly in zip(texts, scores, polys):
        try:
            confidence = float(score)
            points = np.asarray(poly, dtype=np.float64)
        except (ValueError, TypeError, OverflowError):
            continue
        if not isinstance(text, str) or not text.strip() or not 0 <= confidence <= 1:
            continue
        if points.shape != (4, 2) or not np.isfinite(points).all():
            continue
        if (points < 0).any() or (points > (width, height)).any():
            continue
        if not cv2.isContourConvex(points.astype(np.float32)):
            continue
        lines.append(OcrLine(text=text, confidence=confidence,
                             polygon=(points * (scale_x, scale_y)).tolist()))
    return canonicalize_ocr_lines(lines)


def _enhance(image):
    """Photometric changes only. Preserve the inference coordinate frame."""
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY) if image.ndim == 3 else image
    brightness, contrast = cv2.meanStdDev(gray)
    if contrast.item() < 45 or brightness.item() < 85:
        enhanced = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8)).apply(gray)
    else:
        enhanced = cv2.addWeighted(gray, 1.5, cv2.GaussianBlur(gray, (0, 0), 1), -0.5, 0)
    return cv2.cvtColor(enhanced, cv2.COLOR_GRAY2BGR)


def _confirm_weak_lines(primary, retry):
    # Never splice different readings, or move evidence to a repeated token.
    by_text = {}
    for line in retry:
        by_text.setdefault(line.text.strip(), []).append(line)
    for line in primary:
        if line.confidence >= 0.8:
            continue
        matches = by_text.get(line.text.strip(), [])
        if len(matches) != 1 or matches[0].confidence <= line.confidence:
            continue
        a = np.asarray(line.polygon, np.float32)
        b = np.asarray(matches[0].polygon, np.float32)
        intersection, _ = cv2.intersectConvexConvex(a, b)
        union = cv2.contourArea(a) + cv2.contourArea(b) - intersection
        if union > 0 and intersection / union >= 0.7:
            line.confidence = matches[0].confidence


def analyze_image(image: np.ndarray) -> List[OcrLine]:
    """Run one primary pass and at most one targeted recovery pass."""
    ocr = get_ocr_model()
    working, sx, sy = _prepare_ocr_image(image)
    try:
        with _inference_lock:
            lines = _recognized_lines(ocr.ocr(working), working.shape, sx, sy)
    except Exception as exc:
        logger.exception("PaddleOCR execution failed")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={"error": {"code": "OCR_PROCESSING_FAILED", "message": "OCR engine execution failed."}}
        ) from exc

    if not lines or sum(line.confidence < 0.8 for line in lines) * 2 >= len(lines):
        try:
            enhanced = _enhance(working)
            with _inference_lock:
                retry = _recognized_lines(ocr.ocr(enhanced), enhanced.shape, sx, sy)
            if lines:
                _confirm_weak_lines(lines, retry)
            else:
                lines = retry
        except Exception as exc:
            logger.exception("PaddleOCR recovery pass failed")
            if not lines:
                raise HTTPException(500, detail={"error": {
                    "code": "OCR_PROCESSING_FAILED", "message": "OCR recovery failed."
                }}) from exc
    if not lines:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"error": {"code": "NO_USABLE_TEXT_DETECTED", "message": "No aligned OCR text was available."}}
        )
    return lines
