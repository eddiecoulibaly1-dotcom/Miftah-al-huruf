# Cycle 50 — OCR coverage labels and text access for all corpus pages

## Audit (1 December 2026)
- Rechecked branch head `cd6bcdcd`, PR #1 draft, main SHA `93cc96b9`, and CI runs 46627610707 (Reader Quality/OCR PASS) and 46627605566 (Android Debug PASS).
- Re-materialized all three source PDFs and inspected unresolved image-only pages: Bourdah p.78 is colorful calligraphy with noisy OCR across 400-DPI/color-channel variants; p.87 is decorative with no meaningful text. Idrīsiyya p.66 is a blurred rear cover; 24 OCR variants and targeted crops produced only 4 low-confidence words (best average 43.5%), so no speculative transcription was added.
- Barhout p.1 is a cover. Existing index retains only the visually transcribed Latin title/site, marked manual and unconfirmed; the Arabic logo is deliberately omitted. OCR variants were too noisy to replace that transcription.
- Current index counts: Bourdah 85/87 pages with text; Idrīsiyya 65/66; Barhout 34/34 (33 native PDF text-layer pages plus 1 manual cover transcription). Total 184/187 = 98.4% with text. Remaining image-only pages are Bourdah 78, 87 and Idrīsiyya 66. This is availability, not linguistic verification.

## Implementation
- Removed stale static OCR status/count fields from book metadata.
- Home and Corpus cards now compute page-text availability from the loaded OCR index and disclose image-only pages, native PDF text-layer pages and manual cover transcription separately.
- Reader image mode now displays indexed text whenever available, including Barhout native text and its manual cover. The previous `b.ocr === 'aucun'` gate suppressed Barhout text.
- Manual cover transcription now gets its own source label/note and no longer receives an inaccurate “OCR confidence unavailable” warning. OCR sources still require source comparison when confidence is absent.
- Added regression tests for corpus coverage counts, catalog labels, image-mode text visibility and manual-source warning classification.

## Validation
- Local full repository checkout unavailable: DNS/network access to GitHub is blocked in this runtime. Targeted helper behavior will be checked locally; GitHub Actions is the authoritative full check after push.
- No OCR candidate was integrated this cycle because the remaining cover/decorative OCR experiments were unreliable.
- Main, Production and release/signing untouched.
