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

BOOK_PAGE_COUNTS = {"bourda": 87, "idrissiya": 66, "barhout": 34}
OCR_LANGUAGES = ("ara", "ara+eng")


def validate_book_page(book: str, page: int) -> None:
    if book not in BOOK_PAGE_COUNTS:
        raise ValueError(f"unknown book: {book}")
    if not isinstance(page, int) or page < 1 or page > BOOK_PAGE_COUNTS[book]:
        raise ValueError(f"page must be between 1 and {BOOK_PAGE_COUNTS[book]} for {book}")


def summarize_words(words: list[dict[str, Any]]) -> dict[str, Any]:
    valid = []
    for word in words:
        text = str(word.get("text", "")).strip()
        try:
            confidence = float(word.get("confidence"))
        except (TypeError, ValueError):
            confidence = -1
        if text and confidence >= 0:
            valid.append({"text": text, "confidence": round(confidence, 1)})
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


def build_candidate(raw_text: str, method: str, psm: int, words: list[dict[str, Any]], crop_top_ratio: float, rotation_degrees: int = 0, language: str = "ara") -> dict[str, Any]:
    normalized_text = raw_text.strip()
    return {
        "method": method, "psm": psm, "cropTopRatio": crop_top_ratio,
        "text": normalized_text, "ocrTextSha256": hashlib.sha256(normalized_text.encode("utf-8")).hexdigest(),
        "rotationDegrees": rotation_degrees, "direction": "rtl", "language": language,
        "needsHumanReview": True, **summarize_words(words),
    }


def preprocess_variants(image_path: Path, upscale_crop_top: float = 0.065, rotation_degrees: int | None = None) -> tuple[list[tuple[str, float, Image.Image]], str, tuple[int, int]]:
    source = Image.open(image_path).convert("L")
    dimensions = (source.width, source.height)
    digest = hashlib.sha256(image_path.read_bytes()).hexdigest()
    if rotation_degrees is None:
        rotation_degrees = 90 if source.width > source.height else 0
    if rotation_degrees not in (0, 90, 180, 270):
        raise ValueError("rotation_degrees must be 0, 90, 180, 270, or None (auto)")
    rotation_prefix = "rotate-ccw-90-" if rotation_degrees == 90 else (f"rotate-{rotation_degrees}-" if rotation_degrees else "")
    if rotation_degrees:
        source = source.rotate(rotation_degrees, expand=True)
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
    # Extra resolution recovery on the repository's low-resolution 052.jpg.
    # Use an odd Gaussian block size after 2x enlargement; retain the image source.
    crop_ratio = upscale_crop_top
    top = int(source.height * crop_ratio)
    crop = ImageOps.autocontrast(source.crop((0, top, source.width, source.height)))
    scaled = crop.resize((crop.width * 2, crop.height * 2), Image.Resampling.LANCZOS)
    scaled_gray = np.array(scaled)
    _, scaled_otsu = cv2.threshold(scaled_gray, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    scaled_adaptive = cv2.adaptiveThreshold(
        scaled_gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY, 71, 22
    )
    variants.extend([
        (f"{rotation_prefix}otsu-upscale-2x-crop-{crop_ratio:.3f}", crop_ratio, Image.fromarray(scaled_otsu)),
        (f"{rotation_prefix}adaptive71-22-upscale-2x-crop-{crop_ratio:.3f}", crop_ratio, Image.fromarray(scaled_adaptive)),
    ])
    return variants, digest, dimensions


def run_candidates(path: Path, book: str, page: int, upscale_crop_top: float = 0.065, rotation_degrees: int | None = None, language: str = "ara") -> dict[str, Any]:
    validate_book_page(book, page)
    if language not in OCR_LANGUAGES:
        raise ValueError(f"unsupported OCR language: {language}")
    variants, source_sha, dimensions = preprocess_variants(path, upscale_crop_top, rotation_degrees)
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
                    words.append({"text": text, "confidence": confidence})
            candidates.append(build_candidate(raw, method, psm, words, crop_ratio, rotation_degrees, language))
    candidates.sort(key=lambda c: (c["meanConfidence"] if c["meanConfidence"] is not None else -1, c["wordCount"]), reverse=True)
    return {
        "book": book, "page": page, "image": str(path), "imageDimensions": list(dimensions),
        "imageSha256": source_sha, "orientationRotationDegrees": rotation_degrees,
        "tesseractVersion": str(pytesseract.get_tesseract_version()),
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
    parser.add_argument("--language", choices=OCR_LANGUAGES, default="ara", help="Tesseract language model(s), e.g. ara or ara+eng.")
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
    result = run_candidates(args.image, args.book, args.page, args.upscale_crop_top, rotation_override, args.language)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Generated {len(result['candidates'])} raw OCR variants for {args.book} page {args.page}")
    print(f"Image SHA-256: {result['imageSha256']} ({result['imageDimensions'][0]}x{result['imageDimensions'][1]})")
    print("Candidate ranking:")
    for item in result["candidates"]:
        print(f"- {item['method']} PSM {item['psm']}: mean={item['meanConfidence']} median={item['medianConfidence']} words={item['wordCount']} <55={item['lowConfidence55']} <40={item['lowConfidence40']}")


if __name__ == "__main__":
    main()
