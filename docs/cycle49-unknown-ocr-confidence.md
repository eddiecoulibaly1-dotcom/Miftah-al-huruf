# Cycle 49 — Unknown OCR confidence is explicitly review-required

## Audit completed first
- Development branch still points to the Cycle 48 head at the start of this cycle; PR #1 remains open/draft and main is untouched.
- Cycle 48 workflows completed: Reader quality and OCR validation passed; separate Android Debug build passed.
- APK artifact from Android run 46617940190 was downloaded and verified: APK ZIP integrity OK, embedded reader/core and OCR index present. APK size 29,548,199 bytes; SHA-256 `ae6476b10fe42ca0d4f02826ec255623d45b1f9c0a38e4ebc8a2493f32ea48bf`.

## Changes
- OCR quality assessment now adds `confiance OCR indisponible` when the engine supplies no valid confidence score. Missing confidence is not treated as zero, but it is also not presented as a clean/verified result: `needsReview` becomes true.
- Imported-PDF reader shows an explicit manual-review warning for OCR pages with missing confidence and surfaces quality flags.
- Corpus reader shows a separate warning when OCR text has no confidence score; native PDF text-layer extraction is excluded from this warning.
- Corpus reader confidence now prioritizes the local OCR record, including its explicit null, instead of silently falling back to stale indexed confidence.

## Tests
- Added core regression test for unknown-confidence review state.
- Added accessibility/UI regression asserting warnings are visible in both readers.
- Expected test count: 113 (Cycle 48: 111 + 2 new tests).

## Safety
- OCR content is never rewritten, paraphrased, or auto-corrected.
- Unknown confidence is explicitly disclosed and manual comparison with the source is required.
- No merge, Production, main, release signing, or publication.

## Validation status
- Cycle 48 Quality/OCR run 46617951253: PASS.
- Cycle 48 Android Debug run 46617940190: PASS; APK artifact downloaded and integrity verified.
- Cycle 49 CI runs are triggered by the final branch head. Record exact quality/OCR/build outcomes only after they complete.