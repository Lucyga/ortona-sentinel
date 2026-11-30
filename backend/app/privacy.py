"""Image privacy & optimization pipeline: EXIF stripping, resizing, and face/plate blur."""

from io import BytesIO
from pathlib import Path
import uuid

import cv2
import numpy as np
from PIL import Image, ImageOps

from app.config import settings

MAX_DIMENSION = 1600
FACE_CASCADE_PATH = Path(cv2.data.haarcascades) / "haarcascade_frontalface_default.xml"


def _blur_region(img: np.ndarray, x: int, y: int, w: int, h: int) -> None:
    roi = img[y : y + h, x : x + w]
    if roi.size == 0:
        return
    k = max(15, (min(w, h) // 3) | 1)
    img[y : y + h, x : x + w] = cv2.GaussianBlur(roi, (k, k), 0)


def _apply_privacy_blur(rgb_array: np.ndarray) -> np.ndarray:
    """
    Detect and blur faces using OpenCV Haar cascade, plus a lightweight
    aspect-ratio heuristic placeholder for vehicle license plates.
    Ready to be swapped with a dedicated ONNX/YOLO detector if needed.
    """
    bgr = cv2.cvtColor(rgb_array, cv2.COLOR_RGB2BGR)
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)

    if FACE_CASCADE_PATH.exists():
        face_cascade = cv2.CascadeClassifier(str(FACE_CASCADE_PATH))
        faces = face_cascade.detectMultiScale(gray, scaleFactor=1.15, minNeighbors=5, minSize=(24, 24))
        for (x, y, w, h) in faces:
            _blur_region(bgr, int(x), int(y), int(w), int(h))

    # Lightweight placeholder heuristic for high-contrast rectangular plate regions
    edges = cv2.Canny(gray, 100, 220)
    contours, _ = cv2.findContours(edges, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    img_h, img_w = gray.shape
    for cnt in contours:
        x, y, w, h = cv2.boundingRect(cnt)
        if w < 45 or h < 12 or w > img_w * 0.35 or h > img_h * 0.15:
            continue
        aspect = w / float(h)
        if 3.2 <= aspect <= 5.5 and cv2.contourArea(cnt) > 400:
            _blur_region(bgr, x, y, w, h)

    return cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)


def process_and_save_photo(raw_bytes: bytes) -> str:
    """
    1. Open image & apply EXIF orientation
    2. Strip all EXIF/GPS metadata by copying pixel data to a fresh Image
    3. Resize to max 1600px on longest side
    4. Apply face/plate privacy blur
    5. Save optimized JPEG to UPLOAD_DIR and return public URL path
    """
    upload_dir = Path(settings.UPLOAD_DIR)
    upload_dir.mkdir(parents=True, exist_ok=True)

    with Image.open(BytesIO(raw_bytes)) as img:
        oriented = ImageOps.exif_transpose(img)
        rgb = oriented.convert("RGB")
        rgb.thumbnail((MAX_DIMENSION, MAX_DIMENSION), Image.Resampling.LANCZOS)

        arr = np.array(rgb)
        blurred = _apply_privacy_blur(arr)
        clean_img = Image.fromarray(blurred, mode="RGB")

        filename = f"{uuid.uuid4().hex}.jpg"
        dest = upload_dir / filename
        clean_img.save(dest, format="JPEG", quality=84, optimize=True)

    return f"/uploads/{filename}"
