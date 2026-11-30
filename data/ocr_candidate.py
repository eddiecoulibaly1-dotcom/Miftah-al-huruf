#!/usr/bin/env python3
"""Generate raw, comparative OCR candidates from a repository page image.

This script never edits the corpus index and never selects a transcription for
publication. Each candidate preserves Tesseract output and per-word confidence.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import statistics
import subprocess
from pathlib import Path
from typing import Any

import cv2
import pytesseract
from PIL import Image, ImageOps
from pytesseract import Output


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


def build_candidate(raw_text: str, method: str, psm: int, words: list[dict[str, Any]]) -> dict[str, Any]:
    summary = summarize_words(words)
    # Text remains the raw OCR result except for Tesseract's trailing whitespace.
    return {
        "method": method,
        "psm": psm,
        "text": raw_text.strip(),
        "direction": "rtl",
        "language": "ara",
        "needsHumanReview": True,
        **summary,
    }


def prepare_page(path: Path) -> tuple[Image.Image, str]:
    original = Image.open(path).convert("L")
    original = ImageOps.autocontrast(original)
    crop_top = int(original.height * 0.065)
    cropped = original.crop((0, crop_top, original.width, original.height))
    return cropped, hashlib.sha256(path.read_bytes()).hexdigest()


def run_candidates(path: Path, book: str, page: int) -> dict[str, Any]:
    cropped, source_sha = prepare_page(path)
    image = cv2.cvtColor(__import__("numpy").array(cropped), cv2.COLOR_GRAY2BGR)
    _, otsu = cv2.threshold(cv2.cvtColor(image, cv2.COLOR_BGR2GRAY), 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    adaptive = cv2.adaptiveThreshold(
        cv2.cvtColor(image, cv2.COLOR_BGR2GRAY), 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
        cv2.THRESH_BINARY, 35, 11
    )
    variants = [("otsu", otsu), ("adaptive-gaussian-35-11", adaptive)]
    candidates = []
    for method, processed in variants:
        pil_image = Image.fromarray(processed)
        for psm in (6, 4):
            config = f"--psm {psm}"
            raw = pytesseract.image_to_string(pil_image, lang="ara", config=config)
            data = pytesseract.image_to_data(pil_image, lang="ara", config=config, output_type=Output.DICT)
            words = []
            for index, text in enumerate(data.get("text", [])):
                text = str(text).strip()
                try:
                    confidence = float(data["conf"][index])
                except (TypeError, ValueError, KeyError):
                    confidence = -1
                if text:
                    words.append({"text": text, "confidence": confidence})
            candidate = build_candidate(raw, method, psm, words)
            candidates.append(candidate)
    candidates.sort(
        key=lambda c: (
            c["meanConfidence"] if c["meanConfidence"] is not None else -1,
            c["wordCount"],
        ),
        reverse=True,
    )
    return {
        "book": book,
        "page": page,
        "image": str(path),
        "imageSha256": source_sha,
        "tesseractVersion": str(pytesseract.get_tesseract_version()),
        "cropTopRatio": 0.065,
        "note": "Candidates are raw machine output, not verified transcription. Do not merge automatically.",
        "candidates": candidates,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--image", type=Path, required=True)
    parser.add_argument("--book", default="idrissiya")
    parser.add_argument("--page", type=int, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    if not args.image.is_file():
        raise SystemExit(f"Image source not found: {args.image}")
    result = run_candidates(args.image, args.book, args.page)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Generated {len(result['candidates'])} raw OCR variants for {args.book} page {args.page}")
    print(f"Image SHA-256: {result['imageSha256']}")
    print("Candidate ranking:")
    for item in result["candidates"]:
        print(f"- {item['method']} PSM {item['psm']}: mean={item['meanConfidence']} median={item['medianConfidence']} words={item['wordCount']} <55={item['lowConfidence55']} <40={item['lowConfidence40']}")


if __name__ == "__main__":
    main()
