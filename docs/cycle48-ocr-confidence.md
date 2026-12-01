# Cycle 48 — OCR confidence normalization

## Change
- Added `normalizeOCRConfidence`: unknown/invalid confidence values remain `null`, while numeric values are constrained to 0–100 and rounded to one decimal.
- Applied normalization to both imported-PDF OCR and corpus-image OCR paths.
- Applied the same normalization to word confidence values before low-confidence token highlighting.
- OCR quality assessment now reports missing confidence as unknown instead of incorrectly treating it as 0%.

## Regression coverage
- Confidence numeric strings, decimal rounding, clamping, invalid/unknown values, and low-confidence token handling.
- Static regression asserts that both OCR call sites use the helper and that the previous `Number(confidence || 0)` coercion is absent.

## Safety
No OCR text is rewritten, paraphrased, or auto-corrected. Confidence remains an indicator only; uncertain words still require visual/manual review against the source. No changes to main, Production, PR merge, or release signing.

## Validation
CI is triggered by the development-branch commits. Record the final-head quality, OCR validation, Android Debug, and APK artifact status only after the corresponding workflow completes.
