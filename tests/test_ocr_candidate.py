import unittest
from data.ocr_candidate import build_candidate, preprocess_variants, summarize_words\nfrom PIL import Image\nfrom tempfile import TemporaryDirectory\nfrom pathlib import Path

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
        raw = "بسم الله\n الرحمن الرحيم  "
        candidate = build_candidate(raw, "otsu", 6, [{"text": "بسم", "confidence": 88}], 0.065)
        self.assertEqual(candidate["text"], raw.strip())
        self.assertEqual(candidate["method"], "otsu")
        self.assertEqual(candidate["psm"], 6)
        self.assertEqual(candidate["cropTopRatio"], 0.065)
        self.assertEqual(candidate["direction"], "rtl")
        self.assertEqual(candidate["language"], "ara")
        self.assertTrue(candidate["needsHumanReview"])

    def test_upscale_variants_are_present_and_source_hash_is_stable(self):\n        with TemporaryDirectory() as tmp:\n            image = Path(tmp) / 'sample.jpg'\n            Image.new('L', (120, 160), 245).save(image)\n            variants, digest, dimensions = preprocess_variants(image)\n            methods = [method for method, _, _ in variants]\n            self.assertIn('adaptive71-22-upscale-2x-crop-0.065', methods)\n            self.assertIn('otsu-upscale-2x-crop-0.065', methods)\n            self.assertEqual(dimensions, (120, 160))\n            self.assertEqual(len(digest), 64)\n            self.assertEqual(len(variants), 12)\n\n    def test_empty_confidence_data_is_safe_and_does_not_invent_score(self):
        summary = summarize_words([{"text": "garbage", "confidence": -1}])
        self.assertEqual(summary["wordCount"], 0)
        self.assertIsNone(summary["meanConfidence"])
        self.assertIsNone(summary["medianConfidence"])
        self.assertEqual(summary["uncertainWords"], [])

if __name__ == "__main__":
    unittest.main()
