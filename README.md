# Miftah al-Huruf

Prototype mobile-first/offline reader for La Bourdah, Sirr Idrissiya, Barhout/Celcelutiye, plus the technical source.

## What is included
- Offline page-image reader for the three main scanned books.
- Exact Abjad Maghrébin table supplied by the user.
- Exact four-element classification and pivot 2049.
- Three-way arithmetic verification.
- Structured six-part analysis screen.
- Local assistant shell.
- PWA manifest/service worker.

## Android/APK
This package is web/PWA source prepared for Capacitor. A compiled/signed APK is **not included** because the current build environment does not contain a working Android SDK/Gradle toolchain. To package it, put the contents in a Capacitor project, add Android, copy the web assets, and build the release APK with Android Studio/Gradle.

The four source PDFs are included as files; the three main books also have compressed page images for offline reading.


## Lecteur texte et PDF importés (branche de développement)

- Les livres embarqués conservent leur image originale et offrent un mode texte OCR / transcription locale par page.
- Les corrections sont stockées sur l'appareil et exportables; elles ne remplacent pas le texte OCR source.
- L'import d'un PDF local extrait le texte natif page par page. Les pages scannées sont marquées et peuvent être OCRisées à la demande en arabe et français (Tesseract.js; première utilisation nécessite le téléchargement du moteur et des modèles).
- Le PDF importé et ses textes sont enregistrés dans IndexedDB pour une réouverture locale. L'OCR hors ligne dépend du cache du moteur et des modèles déjà téléchargés.
- Tests : `npm test`; syntaxe : `npm run check`. Un workflow de qualité et APK Android debug est ajouté sur la branche `dev/pdf-text-reader`.
