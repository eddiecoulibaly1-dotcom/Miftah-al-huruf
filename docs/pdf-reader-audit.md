# Miftah al-Huruf — audit du lecteur PDF/OCR

**Date : 29 novembre 2026.**

## État Git et préservation
- `main` : commit `93cc96b9ee65f8d6fcd57d9076ce34607fd9365b` (intact).
- Branche de développement : `dev/pdf-text-reader`; PR #1 Draft ouverte, non fusionnée.
- Aucun changement Main/Production. Clone local via Git impossible dans cette session (DNS GitHub indisponible); les tests sont exécutés par GitHub Actions.

## Audit des PDFs source
Les trois PDFs originaux existent dans la Bibliothèque de fichiers, mais ne sont pas intégrés au dépôt/app (pour éviter ~25,5 MB supplémentaires dans l'APK). Le dépôt contient les images de page, complètes, et la vision originale image reste disponible.
- **Bourdah** — 9,896,635 octets; 87 pages; aucune couche texte extractible; images de page présentes. SHA-256 `dcefb612e6f843a6cb624873a53ed9cb6e4ddac7224d9efc90bf3598d4e91789`.
- **Idrīsiyya** — 8,616,779 octets; 66 pages; aucune couche texte extractible; images de page présentes. SHA-256 `7555ad157c266227dcad778df7dbc9bd5c9c0e6003dcbe8bc959cdccc2aa4def`.
- **Barhout** — 6,741,389 octets; 34 pages; 33 pages ont une couche textuelle Latin/Turc (10,577 caractères au total), aucune couche arabe; images de page présentes. SHA-256 `ceb9e6ccca7ec8024aa9e5943abc7b14ba0910c4f79005aa0a0addf10465538b`.
- Source technique `assets/technique.pdf` : 70 pages; texte extrait seulement ~972 caractères, pages largement scannées; le lecteur PDF importé peut OCRiser les pages.

## Couverture OCR préindexée au début de cet audit
- Bourdah : 85/87 pages non vides; OCR existant sans confidence/token-level uncertainty.
- Idrīsiyya : 31/66 pages non vides.
- Barhout : 0/34 pages préindexées; OCR à la demande. La couche PDF existante (quand le PDF source est disponible) est Turkish/Latin, pas Arabic.
- Les textes OCR sont des reconnaissances automatiques, non corrigées; une faible confiance doit être signalée et comparée à l'image.

## Architecture et tests
- PDF.js 4.10.38 : rendu fidèle, extraction de couche texte page par page.
- Tesseract.js 5.1.1 : OCR local `ara+fra` pour pages scannées, progression et confiance.
- IndexedDB : PDF importés, texte OCR, corrections manuelles, erreurs de page; localStorage backup.
- Service Worker/Cache Storage : préparation explicite des ressources OCR; readiness report conservateur.
- CI : `npm run check`, `npm test`, build Android debug `assembleDebug` + artifact.

## CI connue (head 4fab46d)
- Run 46312829457 — Quality PASS et Android Debug PASS.
- Artifact debug APK : 28,415,610 octets; SHA-256 `2dc9ab2c3d539655b1db72f7b78f5f1547fcce2ed9eda577760e7dc43bca6322`; expiration 27 février 2027.
- Vercel : aucun projet Git lié trouvé pour ce dépôt; Preview absente. Test Android appareil et mode avion non attestés.

## Prochaines priorités
1. Préindexer OCR arabe avec confidence pour les pages Idrīsiyya/Barhout, en préservant le texte source PDF Latin/Turc séparément.
2. Re-OCR Bourdah depuis le PDF original haute résolution et comparer à l'index actuel; ne remplacer les textes que si l'évaluation montre un gain.
3. Tester préparation OCR réellement hors connexion sur PWA et APK (action manuelle/device nécessaire).
4. Évaluer OCR natif Android seulement après mesures performance/mémoire/qualité.

## Ré-OCR local réalisé dans ce cycle
- Trois pages Idrīsiyya (6, 7, 9) ont été remplacées par Tesseract 5.5.0 `ara+fra`, 140 DPI; confidence 76.8–86.3. Les mots à confiance faible sont listés pour surlignage inline.
- Les pages 1–5, 8 et 10 ne sont pas remplacées dans cette passe, car le gain n'était pas clair. OCR non corrigé; comparer à l'image.
