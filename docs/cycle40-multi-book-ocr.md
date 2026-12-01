# Cycle 40 — OCR multi-corpus et revue Bourdah page 87

**Date : 1 décembre 2026.** Branche `dev/pdf-text-reader`, PR #1 Draft. Aucun merge, déploiement Production ou Release.

## Audit initial

- PR #1 ouverte/Draft, head initial `fec90fbe450bddbb85923dba0305d50fe9e92547`, base `main` `93cc96b9ee65f8d6fcd57d9076ce34607fd9365b`.
- Index OCR : 187 pages; Bourdah 85/87, Idrīsiyya 65/66, Barhout 33/34. Les pages vides étaient Bourdah 78/87, Idrīsiyya 66, Barhout 1.
- Pages-source Bourdah 78 et 87, Barhout 1 vérifiées visuellement via les images du repo. Page 78 est une page de contenu en arabe; page 87 est une illustration/couverture sans texte de contenu; Barhout 1 est une couverture bilingue avec texte latin et arabe.
- L'audit PDF source complet précédent (Cycle 38) demeure la référence : Bourdah/Idrīsiyya sans couche texte; Barhout pages 2–34 avec couche texte turc/latin, page 1 nécessitant une revue image/OCR. Les PDFs originaux n'ont pas été rematérialisés dans ce cycle.

## Modifications réalisées

1. `data/ocr_candidate.py` : validation book/page par corpus (Bourdah 87, Idrīsiyya 66, Barhout 34), choix de modèle Tesseract `ara` ou `ara+eng`, langue conservée dans les métadonnées candidates et utilisée pour extraction/confiance. Le pipeline reste raw-only; il ne modifie jamais l'index.
2. `.github/workflows/reader-ci.yml` : workflow manual dispatch avec choix book/page/langue/rotation; PR candidate batch sur Bourdah 78 (arabe) et Barhout 1 (arabe+anglais). Pages zéro-padded; page Idrīsiyya 65 auto-rotation désactivée par défaut; chemins source ajoutés aux artifacts.
3. `tests/test_ocr_candidate.py` : tests de plages pages, livre inconnu, language metadata et assertions workflow multi-book.
4. `data/ocr-index.json` : Bourdah page 87 classée `image-only`, texte vide, source/provenance Git blob, dimensions 536×758, 34 444 octets et justification. Aucun OCR inventé.
5. `tests/ocr-index.test.js` : régression couvrant le statut image-only et provenance de la couverture arrière.

## État OCR

- Bourdah page 78 et Barhout page 1 sont des cibles OCR CI, mais les candidates doivent être examinées avant toute intégration.
- Bourdah page 87 ne doit pas être OCR-indexée : illustration/couverture sans contenu textuel.
- Idrīsiyya page 66 reste image-only après l'échec de reconnaissance documenté Cycle 39.
- Toute transcription religieuse demeure brute, non vérifiée, avec seuils de confiance et hashes; aucune correction automatique.

## Validation

La CI a été déclenchée par la mise à jour de la PR; résultats et artifact OCR seront consignés après leur disponibilité. Les tests locaux ne sont pas exécutés dans cet environnement, donc ne pas déclarer de PASS avant les jobs GitHub.

## Gouvernance

PR #1 reste Draft et ciblée sur `main`; la branche de travail seule est modifiée. Main, Production, merge et release APK restent interdits sans validation explicite.
