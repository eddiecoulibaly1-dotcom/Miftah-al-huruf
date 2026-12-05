# Cycle 86 — CI branch coverage and APK validation

## Audit
- Development work is isolated on `dev/pdf-text-reader-cycle86`, created from the latest reviewed PWA/OCR branch `validation/cycle85-pwa-cache`.
- `main` remains the untouched baseline. No merge, deployment, release signing, or production operation is performed.
- The prior Android workflow only listened to pushes on `dev/pdf-text-reader`; the reader quality workflow likewise omitted the current cycle branch. This meant that pushing the active development branch would not automatically produce a current-head Debug APK or run its full validation.

## Change
- Add this cycle branch to both push-trigger lists.
- Extend the Android job-selection condition so the Debug APK job runs on this branch after quality checks.
- Add a regression assertion that the Android workflow continues to include the active branch and excludes `main`.
- Keep the APK unsigned/debug-only and artifact-based. No release or signing credentials are required.

## Validation
The final head must pass `npm run check`, `npm run lint`, `npm run typecheck`, `npm test`, OCR candidate validation, and Android Debug build/archive verification in GitHub Actions. Physical Android and airplane-mode checks remain manual.

## Safety
No PDF source, scan, OCR corpus, transcription, or user correction is changed in this cycle.
