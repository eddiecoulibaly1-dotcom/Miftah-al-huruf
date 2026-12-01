import unittest
import hashlib
from data.ocr_candidate import build_candidate, preprocess_variants, summarize_words, validate_book_page, BOOK_PAGE_COUNTS
from PIL import Image
from tempfile import TemporaryDirectory
from pathlib import Path

class OCRCandidateTest(unittest.TestCase):
    def test_confidence_counts_are_thresholded_and_tokens_preserved(self):
        summary = summarize_words([
            {"text": "الحمد", "confidence": 95},
            {"text": "الله", "confidence": 54},
            {"text": "؟", "confidence": 39},
            {"text": "noise", "confidence": -1},
        ])
        self.assertEqual(summary["wordCount"], 3)
        self.assertEqual(summary["meanConfidence"], 62.7)
        self.assertEqual(summary["medianConfidence"], 54)
        self.assertEqual(summary["lowConfidence55"], 2)
        self.assertEqual(summary["lowConfidence40"], 1)
        self.assertEqual([w["text"] for w in summary["uncertainWords"]], ["الله", "؟"])

    def test_candidate_keeps_raw_text_and_requires_manual_review(self):
        raw = "بسم الله\\n الرحمن الرحيم  "
        candidate = build_candidate(raw, "rotate-ccw-90-otsu", 6, [{"text": "بسم", "confidence": 88}], 0.065, 90)
        self.assertEqual(candidate["text"], raw.strip())
        self.assertEqual(candidate["ocrTextSha256"], hashlib.sha256(raw.strip().encode("utf-8")).hexdigest())
        self.assertEqual(len(candidate["ocrTextSha256"]), 64)
        self.assertEqual(candidate["method"], "rotate-ccw-90-otsu")
        self.assertEqual(candidate["psm"], 6)
        self.assertEqual(candidate["cropTopRatio"], 0.065)
        self.assertEqual(candidate["rotationDegrees"], 90)
        self.assertEqual(candidate["direction"], "rtl")
        self.assertEqual(candidate["language"], "ara")
        self.assertTrue(candidate["needsHumanReview"])

    def test_upscale_variants_are_present_and_source_hash_is_stable(self):
        with TemporaryDirectory() as tmp:
            image = Path(tmp) / "sample.jpg"
            Image.new("L", (120, 160), 245).save(image)
            variants, digest, dimensions = preprocess_variants(image)
            methods = [method for method, _, _ in variants]
            self.assertIn("adaptive71-22-upscale-2x-crop-0.065", methods)
            self.assertIn("otsu-upscale-2x-crop-0.065", methods)
            self.assertEqual(dimensions, (120, 160))
            self.assertEqual(len(digest), 64)
            self.assertEqual(len(variants), 12)

    def test_custom_upscale_crop_ratio_is_reflected_in_candidate_metadata(self):
        with TemporaryDirectory() as tmp:
            image = Path(tmp) / "sample.jpg"
            Image.new("L", (120, 160), 245).save(image)
            variants, _, _ = preprocess_variants(image, 0.05)
            candidate = next(item for item in variants if item[0] == "adaptive71-22-upscale-2x-crop-0.050")
            self.assertEqual(candidate[1], 0.05)
            self.assertEqual(candidate[2].size, (240, 304))

    def test_landscape_scan_generates_counterclockwise_rotation_variants(self):
        with TemporaryDirectory() as tmp:
            image = Path(tmp) / "landscape.jpg"
            Image.new("L", (160, 120), 245).save(image)
            variants, digest, dimensions = preprocess_variants(image)
            self.assertEqual(dimensions, (160, 120), "source dimensions remain unchanged in provenance")
            self.assertEqual(len(variants), 12)
            self.assertTrue(all(method.startswith("rotate-ccw-90-") for method, _, _ in variants))
            self.assertEqual(len(digest), 64)

    def test_book_page_validation_accepts_valid_pages_and_rejects_out_of_range(self):
        self.assertEqual(BOOK_PAGE_COUNTS, {"bourda": 87, "idrissiya": 66, "barhout": 34})
        for book, count in BOOK_PAGE_COUNTS.items():
            validate_book_page(book, 1)
            validate_book_page(book, count)
            with self.assertRaises(ValueError):
                validate_book_page(book, count + 1)
        with self.assertRaises(ValueError):
            validate_book_page("unknown", 1)
        with self.assertRaises(ValueError):
            validate_book_page("bourda", 0)

    def test_candidate_metadata_preserves_mixed_language_setting(self):
        candidate = build_candidate("الله", "autocontrast", 6, [{"text": "الله", "confidence": 90}], 0, 0, "ara+eng")
        self.assertEqual(candidate["language"], "ara+eng")
        self.assertEqual(candidate["direction"], "rtl")
        self.assertTrue(candidate["needsHumanReview"])

    def test_reader_ci_supports_all_books_and_reviews_remaining_pages(self):
        workflow = Path(".github/workflows/reader-ci.yml").read_text(encoding="utf-8")
        self.assertIn("workflow_dispatch:", workflow)
        self.assertIn("book:", workflow)
        self.assertIn("options: [bourda, idrissiya, barhout]", workflow)
        self.assertIn("default: '78'", workflow)
        self.assertIn("github.event.inputs.page || '78'", workflow)
        self.assertIn("language:", workflow)
        self.assertIn("options: [ara, ara+eng]", workflow)
        self.assertIn("tesseract-ocr-eng", workflow)
        self.assertIn('targets=("bourda:78:ara" "bourda:87:ara" "barhout:1:ara+eng")', workflow)
        self.assertIn("assets/${book}/${image_page}.jpg", workflow)
        self.assertIn("--language \"${language}\"", workflow)
        self.assertIn("OCR_SOURCE_PATHS", workflow)
        generation = workflow.index("Validate target(s), generate candidates")
        upload = workflow.index("Upload OCR candidates and source images")
        self.assertLess(generation, upload)
        self.assertIn("ocr-candidates/*.json", workflow)

    def test_empty_confidence_data_is_safe_and_does_not_invent_score(self):
        summary = summarize_words([{"text": "garbage", "confidence": -1}])
        self.assertEqual(summary["wordCount"], 0)
        self.assertIsNone(summary["meanConfidence"])
        self.assertIsNone(summary["medianConfidence"])
        self.assertEqual(summary["uncertainWords"], [])

    def test_landscape_colophon_can_override_auto_rotation(self):
        with TemporaryDirectory() as tmp:
            image = Path(tmp) / "landscape.jpg"
            Image.new("L", (462, 381), 245).save(image)
            auto_variants, _, auto_dimensions = preprocess_variants(image)
            fixed_variants, _, fixed_dimensions = preprocess_variants(image, rotation_degrees=0)
            self.assertEqual(auto_dimensions, (462, 381))
            self.assertEqual(fixed_dimensions, (462, 381))
            self.assertTrue(all(method.startswith("rotate-ccw-90-") for method, _, _ in auto_variants))
            self.assertTrue(all(not method.startswith("rotate-") for method, _, _ in fixed_variants))
            self.assertEqual(len(fixed_variants), 12)


if __name__ == "__main__":
    unittest.main()
