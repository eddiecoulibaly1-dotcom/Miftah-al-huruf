#!/usr/bin/env python3
"""Generate raw OCR variants for a scanned page; never edits the corpus index."""
from __future__ import annotations
import argparse, hashlib, json, statistics
from pathlib import Path
from typing import Any
import cv2
import numpy as np
import pytesseract
from PIL import Image, ImageOps
from pytesseract import Output

BOOK_PAGE_COUNTS = {"bourda": 87, "idrissiya": 66, "barhout": 34, "technique": 216}
OCR_LANGUAGES = ("ara", "ara+eng", "ara+fra")


def validate_book_page(book: str, page: int) -> None:
    if book not in BOOK_PAGE_COUNTS:
        raise ValueError(f"unknown document: {book}")
    if not isinstance(page, int) or page < 1 or page > BOOK_PAGE_COUNTS[book]:
        raise ValueError(f"page must be between 1 and {BOOK_PAGE_COUNTS[book]} for {book}")


def build_source_pdf_provenance(book: str, page: int, source_pdf: Path | None, source_pdf_page: int | None) -> dict[str, Any] | None:
    """Bind a technical-PDF candidate to the exact source file and 1-based PDF page."""
    if book != "technique":
        if source_pdf is not None or source_pdf_page is not None:
            raise ValueError("source PDF provenance is only valid for the technique document")
        return None
    if source_pdf is None or source_pdf_page is None:
        raise ValueError("technical PDF candidates require --source-pdf and --source-pdf-page")
    if source_pdf_page != page:
        raise ValueError("candidate page and source PDF page must match")
    if not source_pdf.is_file():
        raise ValueError(f"source PDF not found: {source_pdf}")
    return {
        "path": source_pdf.as_posix(),
        "page": source_pdf_page,
        "sha256": hashlib.sha256(source_pdf.read_bytes()).hexdigest(),
    }


def summarize_words(words: list[dict[str, Any]]) -> dict[str, Any]:
    """Summarize OCR confidence while retaining token order and optional layout geometry."""
    valid = []
    geometry_fields = ("left", "top", "width", "height")
    layout_fields = {
        "block_num": "block",
        "par_num": "paragraph",
        "line_num": "line",
        "word_num": "word",
    }
    for word in words:
        text = str(word.get("text", "")).strip()
        try:
            confidence = float(word.get("confidence"))
        except (TypeError, ValueError):
            confidence = -1
        if not text or confidence < 0:
            continue

        item = {"text": text, "confidence": round(confidence, 1)}
        try:
            box = {key: int(word[key]) for key in geometry_fields}
        except (KeyError, TypeError, ValueError, OverflowError):
            box = None
        if box and box["width"] > 0 and box["height"] > 0 and box["left"] >= 0 and box["top"] >= 0:
            item["bbox"] = box

        layout = {}
        for source_key, target_key in layout_fields.items():
            try:
                value = int(word[source_key])
            except (KeyError, TypeError, ValueError, OverflowError):
                continue
            if value >= 0:
                layout[target_key] = value
        if layout:
            item["layout"] = layout
        valid.append(item)

    confidences = [item["confidence"] for item in valid]
    return {
        "wordCount": len(valid),
        "meanConfidence": round(statistics.mean(confidences), 1) if confidences else None,
        "medianConfidence": round(statistics.median(confidences), 1) if confidences else None,
        "lowConfidence55": sum(c < 55 for c in confidences),
        "lowConfidence40": sum(c < 40 for c in confidences),
        "uncertainWords": [item for item in valid if item["confidence"] < 55],
        "words": valid,
    }


def build_candidate(
    raw_text: str,
    method: str,
    psm: int,
    words: list[dict[str, Any]],
    crop_top_ratio: float,
    rotation_degrees: int = 0,
    language: str = "ara",
    color_crop_left_ratio: float = 0.0,
    color_crop_right_ratio: float = 0.0,
    recognition_image_dimensions: tuple[int, int] | None = None,
    recognition_image_sha256: str | None = None,
) -> dict[str, Any]:
    normalized_text = raw_text.strip()
    candidate = {
        "method": method, "psm": psm, "cropTopRatio": crop_top_ratio,
        "text": normalized_text, "ocrTextSha256": hashlib.sha256(normalized_text.encode("utf-8")).hexdigest(),
        "rotationDegrees": rotation_degrees, "direction": "rtl", "language": language,
        "colorCropLeftRatio": color_crop_left_ratio, "colorCropRightRatio": color_crop_right_ratio,
        "readingOrder": "tesseract-output-order",
        "needsHumanReview": True, **summarize_words(words),
    }
    if recognition_image_dimensions is not None:
        width, height = (int(recognition_image_dimensions[0]), int(recognition_image_dimensions[1]))
        if width > 0 and height > 0:
            candidate["recognitionImageDimensions"] = [width, height]
            candidate["layoutCoordinateSpace"] = "preprocessed-variant-pixels"
    if recognition_image_sha256:
        candidate["recognitionImageSha256"] = recognition_image_sha256
    return candidate


def preprocess_variants(image_path: Path, upscale_crop_top: float = 0.065, rotation_degrees: int | None = None, color_variants: bool = False, color_crop_top: float = 0.065, color_crop_left: float = 0.0, color_crop_right: float = 0.0) -> tuple[list[tuple[str, float, Image.Image]], str, tuple[int, int]]:
    source_rgb = Image.open(image_path).convert("RGB")
    dimensions = (source_rgb.width, source_rgb.height)
    digest = hashlib.sha256(image_path.read_bytes()).hexdigest()
    if rotation_degrees is None:
        rotation_degrees = 90 if source_rgb.width > source_rgb.height else 0
    if rotation_degrees not in (0, 90, 180, 270):
        raise ValueError("rotation_degrees must be 0, 90, 180, 270, or None (auto)")
    rotation_prefix = "rotate-ccw-90-" if rotation_degrees == 90 else (f"rotate-{rotation_degrees}-" if rotation_degrees else "")
    if rotation_degrees:
        source_rgb = source_rgb.rotate(rotation_degrees, expand=True)
    source = source_rgb.convert("L")
    variants = []
    for crop_ratio in (0.0, 0.065):
        top = int(source.height * crop_ratio)
        crop = ImageOps.autocontrast(source.crop((0, top, source.width, source.height)))
        gray = np.array(crop)
        _, otsu = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
        adaptive35 = cv2.adaptiveThreshold(gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY, 35, 11)
        adaptive51 = cv2.adaptiveThreshold(gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY, 51, 17)
        clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8)).apply(gray)
        _, clahe_otsu = cv2.threshold(clahe, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
        variants.extend([
            (f"{rotation_prefix}autocontrast-crop-{crop_ratio:.3f}", crop_ratio, crop),
            (f"{rotation_prefix}otsu-crop-{crop_ratio:.3f}", crop_ratio, Image.fromarray(otsu)),
            (f"{rotation_prefix}adaptive35-11-crop-{crop_ratio:.3f}", crop_ratio, Image.fromarray(adaptive35)),
            (f"{rotation_prefix}adaptive51-17-crop-{crop_ratio:.3f}", crop_ratio, Image.fromarray(adaptive51)),
            (f"{rotation_prefix}clahe-otsu-crop-{crop_ratio:.3f}", crop_ratio, Image.fromarray(clahe_otsu)),
        ])
    crop_ratio = upscale_crop_top
    top = int(source.height * crop_ratio)
    crop = ImageOps.autocontrast(source.crop((0, top, source.width, source.height)))
    scaled = crop.resize((crop.width * 2, crop.height * 2), Image.Resampling.LANCZOS)
    scaled_gray = np.array(scaled)
    _, scaled_otsu = cv2.threshold(scaled_gray, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    scaled_adaptive = cv2.adaptiveThreshold(scaled_gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY, 71, 22)
    variants.extend([
        (f"{rotation_prefix}otsu-upscale-2x-crop-{crop_ratio:.3f}", crop_ratio, Image.fromarray(scaled_otsu)),
        (f"{rotation_prefix}adaptive71-22-upscale-2x-crop-{crop_ratio:.3f}", crop_ratio, Image.fromarray(scaled_adaptive)),
    ])
    if color_variants:
        ratios = (color_crop_top, color_crop_left, color_crop_right)
        if any(not 0 <= ratio < 0.45 for ratio in ratios) or color_crop_left + color_crop_right >= 0.75:
            raise ValueError("color crop ratios must be in [0, 0.45) and left+right < 0.75")
        top = int(source_rgb.height * color_crop_top)
        left = int(source_rgb.width * color_crop_left)
        right = int(source_rgb.width * (1 - color_crop_right))
        if right - left < 8 or source_rgb.height - top < 8:
            raise ValueError("color crop leaves too little image area")
        color_crop = np.array(source_rgb.crop((left, top, right, source_rgb.height)))
        hsv = cv2.cvtColor(color_crop, cv2.COLOR_RGB2HSV)
        saturation, value = hsv[:, :, 1], hsv[:, :, 2]
        for channel, label in enumerate(("red", "green", "blue")):
            channel_image = ImageOps.autocontrast(Image.fromarray(color_crop[:, :, channel]))
            channel_gray = np.array(channel_image)
            _, channel_otsu = cv2.threshold(channel_gray, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
            variants.append((f"color-{label}-channel-otsu", color_crop_top, Image.fromarray(channel_otsu)))
        color_masks = [
            ("color-saturation-mask", (saturation > 45) & (value > 60)),
            ("color-blue-mask", (hsv[:, :, 0] >= 90) & (hsv[:, :, 0] <= 140) & (saturation > 35) & (value > 60)),
            ("color-green-mask", (hsv[:, :, 0] >= 35) & (hsv[:, :, 0] <= 90) & (saturation > 35) & (value > 60)),
            ("color-red-magenta-mask", ((hsv[:, :, 0] <= 15) | (hsv[:, :, 0] >= 165)) & (saturation > 35) & (value > 60)),
        ]
        for method, mask in color_masks:
            variants.append((method, color_crop_top, Image.fromarray(np.where(mask, 0, 255).astype(np.uint8))))
    return variants, digest, dimensions


def run_candidates(path: Path, book: str, page: int, upscale_crop_top: float = 0.065, rotation_degrees: int | None = None, language: str = "ara", color_variants: bool = False, color_crop_top: float = 0.065, color_crop_left: float = 0.0, color_crop_right: float = 0.0, source_pdf: Path | None = None, source_pdf_page: int | None = None) -> dict[str, Any]:
    validate_book_page(book, page)
    if language not in OCR_LANGUAGES:
        raise ValueError(f"unsupported OCR language: {language}")
    source_pdf_info = build_source_pdf_provenance(book, page, source_pdf, source_pdf_page)
    variants, source_sha, dimensions = preprocess_variants(path, upscale_crop_top, rotation_degrees, color_variants, color_crop_top, color_crop_left, color_crop_right)
    if rotation_degrees is None:
        rotation_degrees = 90 if dimensions[0] > dimensions[1] else 0
    candidates = []
    for method, crop_ratio, image in variants:
        for psm in ((3, 6, 4) if rotation_degrees else (6, 4)):
            config = f"--psm {psm}"
            raw = pytesseract.image_to_string(image, lang=language, config=config)
            data = pytesseract.image_to_data(image, lang=language, config=config, output_type=Output.DICT)
            words = []
            for index, text in enumerate(data.get("text", [])):
                text = str(text).strip()
                try:
                    confidence = float(data["conf"][index])
                except (TypeError, ValueError, KeyError):
                    confidence = -1
                if text:
                    word = {"text": text, "confidence": confidence}
                    for field in ("left", "top", "width", "height", "block_num", "par_num", "line_num", "word_num"):
                        values = data.get(field, [])
                        if index < len(values):
                            word[field] = values[index]
                    words.append(word)
            is_color = method.startswith("color-")
            image_digest = hashlib.sha256()
            image_digest.update(f"{image.mode}:{image.width}x{image.height}\\0".encode("utf-8"))
            image_digest.update(image.tobytes())
            candidates.append(build_candidate(
                raw, method, psm, words, crop_ratio, rotation_degrees, language,
                color_crop_left if is_color else 0.0,
                color_crop_right if is_color else 0.0,
                recognition_image_dimensions=image.size,
                recognition_image_sha256=image_digest.hexdigest(),
            ))
    candidates.sort(key=lambda c: (c["meanConfidence"] if c["meanConfidence"] is not None else -1, c["wordCount"]), reverse=True)
    return {
        "book": book, "page": page, "image": str(path), "imageDimensions": list(dimensions),
        "imageSha256": source_sha, "orientationRotationDegrees": rotation_degrees,
        "tesseractVersion": str(pytesseract.get_tesseract_version()),
        "colorVariantsEnabled": color_variants,
        "colorCropRatios": {"top": color_crop_top, "left": color_crop_left, "right": color_crop_right} if color_variants else None,
        **({"sourcePdf": source_pdf_info} if source_pdf_info is not None else {}),
        "note": "Candidates are raw machine output, not verified transcription. Do not merge automatically.",
        "candidates": candidates,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--image", type=Path, required=True)
    parser.add_argument("--book", choices=tuple(BOOK_PAGE_COUNTS), default="idrissiya")
    parser.add_argument("--page", type=int, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--upscale-crop-top", type=float, default=0.065, help="Top crop ratio for 2x upscale candidates (0 to <1).")
    parser.add_argument("--rotation-degrees", choices=("auto", "0", "90", "180", "270"), default="auto", help="Image rotation override; auto rotates landscape scans 90° counter-clockwise.")
    parser.add_argument("--language", choices=OCR_LANGUAGES, default="ara", help="Tesseract language model(s), e.g. ara, ara+eng, or ara+fra.")
    parser.add_argument("--color-variants", action="store_true", help="Generate supplemental color-channel and hue-mask OCR candidates for colored scans.")
    parser.add_argument("--color-crop-top", type=float, default=0.065)
    parser.add_argument("--color-crop-left", type=float, default=0.0)
    parser.add_argument("--color-crop-right", type=float, default=0.0)
    parser.add_argument("--source-pdf", type=Path, help="Original PDF used to render a technical-document page.")
    parser.add_argument("--source-pdf-page", type=int, help="1-based page number in --source-pdf; must equal --page.")
    args = parser.parse_args()
    if not 0 <= args.upscale_crop_top < 1:
        parser.error("--upscale-crop-top must be in [0, 1)")
    try:
        validate_book_page(args.book, args.page)
    except ValueError as error:
        parser.error(str(error))
    if not args.image.is_file():
        raise SystemExit(f"Image source not found: {args.image}")
    rotation_override = None if args.rotation_degrees == 'auto' else int(args.rotation_degrees)
    color_ratios = (args.color_crop_top, args.color_crop_left, args.color_crop_right)
    if any(not 0 <= ratio < 0.45 for ratio in color_ratios) or args.color_crop_left + args.color_crop_right >= 0.75:
        parser.error("color crop ratios must be in [0, 0.45) and left+right < 0.75")
    result = run_candidates(args.image, args.book, args.page, args.upscale_crop_top, rotation_override, args.language, args.color_variants, args.color_crop_top, args.color_crop_left, args.color_crop_right, args.source_pdf, args.source_pdf_page)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Generated {len(result['candidates'])} raw OCR variants for {args.book} page {args.page}")
    print(f"Image SHA-256: {result['imageSha256']} ({result['imageDimensions'][0]}x{result['imageDimensions'][1]})")
    print("Candidate ranking:")
    for item in result["candidates"]:
        print(f"- {item['method']} PSM {item['psm']}: mean={item['meanConfidence']} median={item['medianConfidence']} words={item['wordCount']} <55={item['lowConfidence55']} <40={item['lowConfidence40']}")


if __name__ == "__main__":
    main()
