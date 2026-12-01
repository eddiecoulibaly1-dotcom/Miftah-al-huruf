import unittest
import hashlib
from data.ocr_candidate import build_candidate, preprocess_variants, summarize_words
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

    def test_reader_ci_targets_one_page_and_uploads_generated_candidate(self):
        workflow = Path(".github/workflows/reader-ci.yml").read_text(encoding="utf-8")
        self.assertIn("workflow_dispatch:", workflow)
        self.assertIn("inputs:", workflow)
        self.assertIn("OCR_PAGE:", workflow)
        self.assertIn("default: '66'", workflow)
        self.assertIn("github.event.inputs.page || '66'", workflow)
        self.assertIn('OCR_ROTATION_DEGREES', workflow)
        self.assertIn('assets/idrissiya/${OCR_IMAGE_PAGE}.jpg', workflow)
        self.assertIn('--rotation-degrees "$OCR_ROTATION_DEGREES"', workflow)
        self.assertIn('[[ "$OCR_PAGE" == "65" && "$OCR_ROTATION" == "auto" ]]', workflow)
        self.assertIn("OCR_PAGE must be an integer from 1 to 66", workflow)
        generation = workflow.index("Generate Idrīsiyya OCR candidates")
        upload = workflow.index("Upload Idrīsiyya OCR candidates and source")
        self.assertLess(generation, upload)
        self.assertIn('ocr-candidates/idrissiya-${OCR_PAGE}-repository-scan.json', workflow)
        self.assertIn("printf -v OCR_IMAGE_PAGE '%03d' \"$OCR_PAGE\"", workflow)
        self.assertIn("assets/idrissiya/${{ env.OCR_IMAGE_PAGE }}.jpg", workflow)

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
