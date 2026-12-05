# Cycle 82 — navigation bidirectionnelle texte OCR ↔ scan

## Objectif
Permettre de retrouver sur le scan original un mot sélectionné dans la transcription OCR, sans normaliser, corriger ni réécrire le texte source.

## Implémentation
- `mapOcrGeometryToTextRanges(text, wordGeometry)` associe les boîtes OCR à des plages UTF-16 exactes dans le texte brut.
- Les occurrences sont comptées dans l'ordre Tesseract pour chaque token exact; aucun rapprochement flou ou normalisation Unicode n'est effectué.
- Le lecteur ajoute l'action « Localiser la sélection sur le scan » sous le texte OCR.
- L'action exige la sélection exacte d'un seul mot dans la transcription affichée.
- Les corrections manuelles sont explicitement exclues du mapping, car leurs positions ne correspondent pas nécessairement au texte OCR brut.
- La boîte cible est affichée même si sa confiance dépasse le seuil d'incertitude, reçoit un état visuel sélectionné et prend le focus après le rendu PDF.js.
- Le chemin inverse scan → texte conserve l'index de géométrie pour retrouver la même boîte.

## Sécurité documentaire
- Aucun texte OCR ou religieux/technique n'est modifié.
- Les correspondances absentes ou ambiguës ne sont pas devinées; l'interface explique qu'aucune boîte exacte n'a été trouvée.
- Les coordonnées invalides sont rejetées par le sanitiseur existant.
- Le texte reste sélectionnable et copiable; aucune couche de boutons n'est ajoutée à chaque mot.

## Validation
- Tests unitaires pour occurrences arabes/latines répétées, boîtes invalides et tokens absents.
- Tests d'intégration statiques pour le contrôle de sélection, l'état accessible et la protection des corrections.
- CI sur la branche dédiée : check, ESLint, typecheck, tests JavaScript, OCR et build Android Debug.
