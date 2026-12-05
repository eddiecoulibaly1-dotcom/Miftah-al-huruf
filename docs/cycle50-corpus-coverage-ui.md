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


## Cycle 50 final source/CI addendum (1 December 2026)

- Independent source extraction with `pdftotext -layout`: Barhout 10,827 raw characters and 10,758 characters after trimming each page; 33 pages have a native text layer (pages 2–34), page 1 is image-only. The OCR index contains those 10,758 native characters plus 32 manually transcribed cover characters, total 10,790. The Cycle 32 PyMuPDF counts (10,611 raw / 10,577 trimmed) are retained as method-specific historical values, not treated as interchangeable.
- OCR CI candidate review: Barhout p.1 24 variants; best full-page result is 92% on only the website (1 word), while the title candidate is 61.7% mean / 59 median, 17 words, 7 below 55% and 4 below 40%. No candidate replaces the current manual cover transcription.
- Idrīsiyya p.41: 24 candidates; best mean 72.3%, median 85%, 263 words, 59 below 55%, 32 below 40%; not integrated/replaced. Bourdah p.78: 38 color-aware candidates; best mean 42.5%, median 47%, 45 words, 29 below 55%, 19 below 40%; remains image-only.
- Final-head CI on `39708ece5c1da97a2c9a210ec0405977f9fd350d`: push Run 46638085913 PASS (check/lint/typecheck, 117/117 tests, Android Debug build, artifact); PR Run 46638094447 PASS (Quality 117/117 + OCR candidates). PR Android job intentionally skipped; the push workflow produced the APK.
- Debug APK downloaded and verified: 29,548,928 bytes; SHA-256 `eebfc62d53d672034134ba42166358d5f1c4f324b09bcb040ddf95403a018548`. Artifact ZIP digest `sha256:52281298ced1011632bd185d74ddf543eb36fd72cef22095e15bf15fa28f63e`. OCR candidate ZIP digest `sha256:2a1760957ed6582f97d53c1430fc27cbb1b01c1caaaa3c9fd0e7f3ea2327b7dc`. No OCR candidate was merged into the index.
