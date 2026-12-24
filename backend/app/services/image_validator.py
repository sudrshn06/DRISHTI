import hashlib
from io import BytesIO
from PIL import Image
import cv2
import numpy as np
from fastapi import UploadFile, HTTPException, status
from app.core.config import settings


def upload_limit():
    return int(settings.max_upload_size_mb * 1024 * 1024)


def check_dimensions(width, height):
    if width * height > 20_000_000 or max(width, height) > 16_384:
        raise HTTPException(400, detail={"error": {
            "code": "IMAGE_DIMENSIONS_TOO_LARGE",
            "message": "Image exceeds 20 megapixels or 16384 pixels on one side.",
        }})

def validate_and_decode_image(file: UploadFile) -> tuple[np.ndarray, str]:
    """
    Validates the uploaded file for:
    - Existence
    - File size <= 10MB
    - Magic bytes signature (JPEG or PNG)
    - Valid image decoding via OpenCV
    - Image dimensions <= 20 MP

    Returns a tuple of (decoded_image, sha256_hash).
    Raises HTTPException on validation failure.
    """
    if not file:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"error": {"code": "INVALID_FILE_TYPE", "message": "No file uploaded."}}
        )

    # Read bytes
    file_bytes = file.file.read(upload_limit() + 1)
    
    # Not empty check
    if len(file_bytes) == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"error": {"code": "INVALID_IMAGE", "message": "File is empty."}}
        )

    # Size check (10 MB = 10 * 1024 * 1024 bytes)
    max_bytes = upload_limit()
    if len(file_bytes) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail={"error": {"code": "IMAGE_TOO_LARGE", "message": f"Image exceeds {settings.max_upload_size_mb} MB limit."}}
        )

    # Magic bytes check for JPEG (FF D8) or PNG (89 50 4E 47)
    is_jpeg = file_bytes.startswith(b'\xff\xd8')
    is_png = file_bytes.startswith(b'\x89PNG\r\n\x1a\n')
    
    mime = "image/jpeg" if is_jpeg else "image/png" if is_png else None
    declared = (file.content_type or "").split(";")[0].strip().lower()
    if (mime not in settings.allowed_mime_types
            or declared not in ("", "application/octet-stream", mime)):
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail={"error": {"code": "INVALID_FILE_TYPE", "message": "Only JPEG and PNG images are supported."}}
        )

    # Read metadata only before allocating the OpenCV raster.
    try:
        with Image.open(BytesIO(file_bytes), formats=("JPEG", "PNG")) as header:
            check_dimensions(*header.size)
            if getattr(header, "is_animated", False):
                raise ValueError("Multiple frames")
            if header.format != ("JPEG" if is_jpeg else "PNG"):
                raise ValueError("Unexpected format")
    except Image.DecompressionBombError:
        raise HTTPException(400, detail={"error": {
            "code": "IMAGE_DIMENSIONS_TOO_LARGE", "message": "Image dimensions exceed the supported limit."
        }}) from None
    except (OSError, ValueError, SyntaxError, OverflowError):
        raise HTTPException(400, detail={"error": {
            "code": "INVALID_IMAGE", "message": "Provide a valid single-frame JPEG or PNG photograph."
        }}) from None

    # Calculate SHA-256 of original bytes
    sha256_hash = hashlib.sha256(file_bytes).hexdigest()

    # Decode via OpenCV
    np_array = np.frombuffer(file_bytes, np.uint8)
    try:
        decoded_image = cv2.imdecode(np_array, cv2.IMREAD_COLOR)
    except cv2.error:
        decoded_image = None

    if decoded_image is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"error": {"code": "INVALID_IMAGE", "message": "The uploaded file could not be decoded as a valid image."}}
        )

    # Dimensions check (<= 20 MP)
    height, width = decoded_image.shape[:2]
    check_dimensions(width, height)

    return decoded_image, sha256_hash
