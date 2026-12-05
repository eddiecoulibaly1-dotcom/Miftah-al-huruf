# Cycle 76 — Géométrie OCR et ordre des mots

## Objectif

Préserver les informations spatiales produites par Tesseract afin de faciliter l'examen humain des lignes, colonnes et tableaux des pages scannées, notamment dans le Kashkūl technique.

## Changements

- Chaque mot reconnu conserve son texte brut et son score de confiance.
- Lorsque Tesseract fournit des coordonnées valides, le candidat conserve la boîte englobante `left/top/width/height`.
- Les identifiants de bloc, paragraphe, ligne et mot sont conservés lorsqu'ils sont disponibles.
- L'ordre du tableau `words` reste celui renvoyé par Tesseract; le candidat l'indique explicitement avec `readingOrder`.
- Chaque variante indique ses dimensions propres, son espace de coordonnées (`preprocessed-variant-pixels`) et l'empreinte SHA-256 de ses pixels.
- Les géométries incomplètes ou invalides sont omises; aucune coordonnée n'est estimée ou inventée.

## Limite importante

Les coordonnées appartiennent à l'image prétraitée exacte utilisée par Tesseract, pas directement au PDF original. Les variantes peuvent inclure rotation, recadrage, seuillage ou agrandissement. Elles ne doivent donc pas être superposées à la page PDF originale sans appliquer une transformation inverse documentée. Aucune reconstruction automatique de tableau ou réorganisation des colonnes n'est effectuée.

## Intégrité documentaire

Le texte OCR reste brut, avec `needsHumanReview=true`. Les scores, boîtes et identifiants de ligne servent à l'inspection et ne constituent pas une validation du contenu. Aucun candidat n'est intégré automatiquement dans `data/ocr-index.json`; aucune source PDF, image, transcription ou correction manuelle n'est modifiée.

## Tests

- conservation de l'ordre des mots;
- conservation des boîtes et identifiants de ligne;
- omission des géométries invalides ou incomplètes;
- liaison des coordonnées aux dimensions et au hash de la variante prétraitée.

