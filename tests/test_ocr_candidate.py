import unittest
import hashlib
from data.ocr_candidate import build_candidate, build_source_pdf_provenance, build_variant_to_source_matrix, transform_bbox_to_source, preprocess_variants, summarize_words, validate_book_page, BOOK_PAGE_COUNTS, OCR_LANGUAGES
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

    def test_word_summary_preserves_bounding_boxes_line_ids_and_output_order(self):
        summary = summarize_words([
            {
                "text": "بسم", "confidence": 91,
                "left": "12", "top": "24", "width": "40", "height": "18",
                "block_num": "1", "par_num": "1", "line_num": "2", "word_num": "1",
            },
            {
                "text": "الله", "confidence": 48,
                "left": "58", "top": "24", "width": "31", "height": "18",
                "block_num": "1", "par_num": "1", "line_num": "2", "word_num": "2",
            },
        ])
        self.assertEqual([word["text"] for word in summary["words"]], ["بسم", "الله"])
        self.assertEqual(summary["words"][0]["bbox"], {"left": 12, "top": 24, "width": 40, "height": 18})
        self.assertEqual(summary["words"][0]["layout"], {"block": 1, "paragraph": 1, "line": 2, "word": 1})
        self.assertEqual(summary["uncertainWords"][0]["bbox"]["left"], 58)
        self.assertEqual(summary["lowConfidence55"], 1)

    def test_invalid_or_incomplete_word_geometry_is_not_fabricated(self):
        summary = summarize_words([
            {"text": "نص", "confidence": 80, "left": "0", "top": "0", "width": "0", "height": "12"},
            {"text": "آخر", "confidence": 70, "left": "5", "top": "8", "width": "20"},
        ])
        self.assertTrue(all("bbox" not in word for word in summary["words"]))

    def test_candidate_binds_word_geometry_to_exact_preprocessed_variant(self):
        candidate = build_candidate(
            "نص عربي", "otsu", 6,
            [{"text": "نص", "confidence": 90, "left": 4, "top": 8, "width": 20, "height": 12}],
            0.065, 0, "ara+fra",
            recognition_image_dimensions=(640, 480),
            recognition_image_sha256="a" * 64,
        )
        self.assertEqual(candidate["readingOrder"], "tesseract-output-order")
        self.assertEqual(candidate["recognitionImageDimensions"], [640, 480])
        self.assertEqual(candidate["layoutCoordinateSpace"], "preprocessed-variant-pixels")
        self.assertEqual(candidate["recognitionImageSha256"], "a" * 64)
        self.assertEqual(candidate["words"][0]["bbox"], {"left": 4, "top": 8, "width": 20, "height": 12})
        self.assertTrue(candidate["needsHumanReview"])

    def test_variant_to_source_maps_upscaled_cropped_boxes_and_normalizes_them(self):
        matrix = build_variant_to_source_matrix((100, 200), 0, crop_top_px=20, scale_x=2)
        mapped = transform_bbox_to_source(
            {"left": 20, "top": 10, "width": 40, "height": 20},
            matrix,
            (100, 200),
        )
        self.assertEqual(mapped["bbox"], {"left": 10, "top": 25, "width": 20, "height": 10})
        self.assertEqual(mapped["normalized"], {"left": 0.1, "top": 0.125, "width": 0.2, "height": 0.05})

    def test_variant_to_source_handles_all_right_angle_rotations(self):
        cases = (
            ((160, 120), 0, 0, 0, {"left": 0, "top": 0, "width": 20, "height": 30},
             {"left": 0, "top": 0, "width": 20, "height": 30}),
            ((160, 120), 90, 0, 10, {"left": 0, "top": 0, "width": 20, "height": 30},
             {"left": 120, "top": 0, "width": 30, "height": 20}),
            ((160, 120), 180, 5, 10, {"left": 0, "top": 0, "width": 20, "height": 30},
             {"left": 135, "top": 80, "width": 20, "height": 30}),
            ((160, 120), 270, 12, 16, {"left": 0, "top": 0, "width": 20, "height": 30},
             {"left": 16, "top": 88, "width": 30, "height": 20}),
        )
        for dimensions, rotation, crop_left, crop_top, box, expected in cases:
            with self.subTest(rotation=rotation):
                matrix = build_variant_to_source_matrix(dimensions, rotation, crop_left, crop_top)
                mapped = transform_bbox_to_source(box, matrix, dimensions)
                self.assertEqual(mapped["bbox"], expected)

    def test_candidate_attaches_source_image_boxes_only_when_transform_is_known(self):
        matrix = build_variant_to_source_matrix((100, 200), 0, crop_top_px=20, scale_x=2)
        candidate = build_candidate(
            "نص عربي", "otsu-upscale-2x", 6,
            [{"text": "نص", "confidence": 90, "left": 20, "top": 10, "width": 40, "height": 20}],
            0.1, 0, "ara+fra",
            recognition_image_dimensions=(200, 360),
            recognition_image_sha256="b" * 64,
            source_image_dimensions=(100, 200),
            variant_to_source_matrix=matrix,
        )
        word = candidate["words"][0]
        self.assertEqual(candidate["sourceImageDimensions"], [100, 200])
        self.assertEqual(candidate["sourceImageCoordinateSpace"], "source-image-pixels")
        self.assertEqual(candidate["variantToSourceMatrix"], [0.5, 0.0, 0.0, 0.5, 0.0, 20.0])
        self.assertEqual(word["sourceBbox"], {"left": 10, "top": 25, "width": 20, "height": 10})
        self.assertEqual(word["sourceBboxNormalized"], {"left": 0.1, "top": 0.125, "width": 0.2, "height": 0.05})
        self.assertEqual(candidate["uncertainWords"], [])

    def test_invalid_source_transform_is_rejected_without_inventing_geometry(self):
        with self.assertRaises(ValueError):
            build_variant_to_source_matrix((100, 200), 45)
        with self.assertRaises(ValueError):
            build_variant_to_source_matrix((100, 200), 0, scale_x=0)
        self.assertIsNone(transform_bbox_to_source(
            {"left": 1, "top": 1, "width": 10, "height": 10},
            (float("nan"), 0, 0, 1, 0, 0),
            (100, 200),
        ))
        self.assertIsNone(transform_bbox_to_source(
            {"left": 500, "top": 500, "width": 10, "height": 10},
            (1, 0, 0, 1, 0, 0),
            (100, 200),
        ))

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

    def test_color_variants_are_opt_in_and_record_crop_provenance(self):
        with TemporaryDirectory() as tmp:
            image = Path(tmp) / "colored.jpg"
            from PIL import ImageDraw
            source = Image.new("RGB", (120, 160), "white")
            draw = ImageDraw.Draw(source)
            draw.line((10, 35, 100, 35), fill=(30, 80, 220), width=4)
            draw.line((10, 65, 100, 65), fill=(30, 180, 60), width=4)
            draw.line((10, 95, 100, 95), fill=(230, 30, 120), width=4)
            source.save(image)
            default_variants, _, _ = preprocess_variants(image)
            color_variants, digest, dimensions = preprocess_variants(
                image, color_variants=True, color_crop_top=0.10, color_crop_left=0.15, color_crop_right=0.05
            )
            methods = [method for method, _, _ in color_variants]
            self.assertEqual(len(default_variants), 12)
            self.assertEqual(len(color_variants), 19)
            for method in ("color-red-channel-otsu", "color-green-channel-otsu", "color-blue-channel-otsu",
                           "color-saturation-mask", "color-blue-mask", "color-green-mask", "color-red-magenta-mask"):
                self.assertIn(method, methods)
            candidate = build_candidate("raw", "color-red-channel-otsu", 6, [{"text": "raw", "confidence": 40}], 0.10, 0, "ara", 0.15, 0.05)
            self.assertEqual(candidate["colorCropLeftRatio"], 0.15)
            self.assertEqual(candidate["colorCropRightRatio"], 0.05)
            color_image = next(image for method, _, image in color_variants if method == "color-red-channel-otsu")
            self.assertEqual(color_image.size, (96, 144))
            self.assertEqual(dimensions, (120, 160))
            self.assertEqual(len(digest), 64)

    def test_color_crop_ratios_reject_invalid_values(self):
        with TemporaryDirectory() as tmp:
            image = Path(tmp) / "sample.jpg"
            Image.new("RGB", (120, 160), "white").save(image)
            with self.assertRaises(ValueError):
                preprocess_variants(image, color_variants=True, color_crop_left=0.45)
            with self.assertRaises(ValueError):
                preprocess_variants(image, color_variants=True, color_crop_left=0.4, color_crop_right=0.4)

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
        self.assertEqual(BOOK_PAGE_COUNTS, {"bourda": 87, "idrissiya": 66, "barhout": 34, "technique": 216})
        for book, count in BOOK_PAGE_COUNTS.items():
            validate_book_page(book, 1)
            validate_book_page(book, count)
            with self.assertRaises(ValueError):
                validate_book_page(book, count + 1)
        with self.assertRaises(ValueError):
            validate_book_page("unknown", 1)
        with self.assertRaises(ValueError):
            validate_book_page("bourda", 0)
        validate_book_page("technique", 1)
        validate_book_page("technique", 216)
        with self.assertRaises(ValueError):
            validate_book_page("technique", 217)

    def test_technical_pdf_candidates_require_and_hash_exact_source_page(self):
        with TemporaryDirectory() as tmp:
            source_pdf = Path(tmp) / "technique.pdf"
            source_pdf.write_bytes(b"%PDF-1.5\\nsource fixture")
            metadata = build_source_pdf_provenance("technique", 216, source_pdf, 216)
            self.assertEqual(metadata["page"], 216)
            self.assertEqual(metadata["path"], source_pdf.as_posix())
            self.assertEqual(metadata["sha256"], hashlib.sha256(source_pdf.read_bytes()).hexdigest())
            with self.assertRaises(ValueError):
                build_source_pdf_provenance("technique", 2, source_pdf, 1)
            with self.assertRaises(ValueError):
                build_source_pdf_provenance("technique", 1, None, None)
            with self.assertRaises(ValueError):
                build_source_pdf_provenance("bourda", 1, source_pdf, 1)

    def test_french_arabic_ocr_language_is_available_in_candidate_tooling(self):
        self.assertIn("ara+fra", OCR_LANGUAGES)
        candidate = build_candidate(
            "نص فرنسي/arabe", "autocontrast", 6,
            [{"text": "نص", "confidence": 91}], 0.065, 0, "ara+fra"
        )
        self.assertEqual(candidate["language"], "ara+fra")
        self.assertTrue(candidate["needsHumanReview"])

    def test_candidate_metadata_preserves_mixed_language_setting(self):
        candidate = build_candidate("الله", "autocontrast", 6, [{"text": "الله", "confidence": 90}], 0, 0, "ara+eng")
        self.assertEqual(candidate["language"], "ara+eng")
        self.assertEqual(candidate["direction"], "rtl")
        self.assertTrue(candidate["needsHumanReview"])

    def test_reader_ci_supports_all_books_and_reviews_remaining_pages(self):
        workflow = Path(".github/workflows/reader-ci.yml").read_text(encoding="utf-8")
        self.assertIn("workflow_dispatch:", workflow)
        self.assertIn("book:", workflow)
        self.assertIn("options: [bourda, idrissiya, barhout, technique]", workflow)
        self.assertIn("default: 'idrissiya'", workflow)
        self.assertIn("default: '41'", workflow)
        self.assertIn("github.event.inputs.book || 'idrissiya'", workflow)
        self.assertIn("github.event.inputs.page || '41'", workflow)
        self.assertIn("language:", workflow)
        self.assertIn("default: 'ara+fra'", workflow)
        self.assertIn("options: [ara, ara+eng, ara+fra]", workflow)
        self.assertIn("tesseract-ocr-eng", workflow)
        self.assertIn("tesseract-ocr-fra", workflow)
        self.assertIn('targets=("idrissiya:41:ara+fra:plain" "bourda:78:ara+fra:color" "barhout:1:ara+eng:plain" "technique:50:ara+fra:plain")', workflow)
        self.assertIn("color_variants:", workflow)
        self.assertIn("color_crop_left:", workflow)
        self.assertIn("--color-variants", workflow)
        self.assertIn("--color-crop-left", workflow)
        self.assertIn("assets/${book}/${image_page}.jpg", workflow)
        self.assertIn("--language \"${language}\"", workflow)
        self.assertIn("OCR_SOURCE_PATHS", workflow)
        self.assertIn("poppler-utils", workflow)
        self.assertIn("pdfinfo", workflow)
        self.assertIn("pdftoppm", workflow)
        self.assertIn("assets/technique.pdf", workflow)
        self.assertIn("--source-pdf-page", workflow)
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
