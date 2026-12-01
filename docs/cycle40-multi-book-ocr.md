# Cycle 40 — OCR multi-corpus, revue page 78 et couverture Barhout

**Date : 1 décembre 2026.** Branche `dev/pdf-text-reader`, PR #1 Draft. Aucun merge, déploiement Production ou Release.

## Audit initial

- PR #1 ouverte/Draft, base `main` `93cc96b9ee65f8d6fcd57d9076ce34607fd9365b`.
- Index OCR : 187 pages; Bourdah 85/87, Idrīsiyya 65/66, Barhout 33/34 avant revue.
- Pages vides au début du cycle : Bourdah 78/87, Idrīsiyya 66, Barhout 1.
- Pages-source Bourdah 78 (page de contenu arabe colorée), Bourdah 87 (couverture arrière décorative) et Barhout 1 (couverture CELCELUTIYE DUASI) inspectées visuellement.
- PDF Bourdah original non retrouvé dans la Library via recherches de titre/source. L’audit PDF complet précédent (Cycle 38) reste la référence : Bourdah et Idrīsiyya sans couche texte; Barhout pages 2–34 avec couche native turc/latin. Les PDFs originaux n’ont pas été rematérialisés dans ce cycle.

## OCR page 78 — refus d’intégration

- 24 candidates CI Tesseract 5.3.4 Arabic.
- Meilleure candidate : Otsu, crop haut 6,5%, PSM 4 : moyenne 42,5%, médiane 47%, 45 tokens, 29 sous 55%, 19 sous 40%, 156 caractères.
- Tesseract 5.5.0 local a été essayé avec masks de couleurs et crops par ligne. Un candidat 68,8% ne contenait que 8 tokens; autre 60,8%/100 tokens était bruité. OCR par ligne restait fragmentaire (moyennes approximatives 30–47%).
- Décision : **page 78 image-only**, aucune transcription religieuse indexée. Scan fidèle conservé, source SHA-256/Git blob, dimensions, bytes, métriques et hashes de trois candidates alternatives ajoutés. Aucun texte corrigé/inventé.

## Page 1 Barhout — métadonnées de couverture

- 24 candidates CI arabe+anglais.
- Meilleur score full-page 92% (PSM 4) : un seul token, `islamiyet.mobi`; meilleure candidate plus complète PSM 6 : 61,7% moyenne/59% médiane, 17 tokens, 7 sous 55% et 4 sous 40%, titre reconnu partiellement.
- Après inspection visuelle, les deux éléments latins nettement lisibles sont indexés en **transcription manuelle de couverture** (pas OCR) : `CELCELUTIYE DUASI` et `islamiyet.mobi`. Le logo arabe n’est pas transcrit; le texte de la prière n’est pas ajouté. Confirmation utilisateur requise. Hash du texte, image, dimensions et provenance conservés.
- Le statut d’extraction est `manual-cover-transcription`, distinct de `ocr-indexed`.

## Page 87 Bourdah

- Couverture arrière/illustration, sans contenu textuel à transcrire.
- Classée `image-only`, texte vide, provenance Git blob, dimensions 536×758 et 34 444 octets. Aucun OCR inutile.

## Inventaire recalculé

- Bourdah : 85/87 text pages; 78 et 87 restent sans transcription (p.87 couverture).
- Idrīsiyya : 65/66; p.66 image-only.
- Barhout : 34/34; p.1 contient seulement les métadonnées de couverture manuellement transcrites, non confirmées par utilisateur.
- Total : **184/187 (98,4%)** avec texte. Trois pages restent sans transcription : Bourdah 78, Bourdah 87 et Idrīsiyya 66; une seule est une page de contenu (Bourdah 78), les deux autres sont des couvertures.

## Modifications Cycle 40

1. `data/ocr_candidate.py` : validation book/page (87/66/34), choix langue Tesseract `ara`/`ara+eng`, langue conservée dans les métadonnées candidates et utilisée pour extraction/confiance.
2. `.github/workflows/reader-ci.yml` : manual dispatch book/page/langue/rotation; PR batch OCR Bourdah 78 (`ara`) et Barhout 1 (`ara+eng`); sources ajoutées aux artifacts.
3. `tests/test_ocr_candidate.py` : tests de ranges, book invalide, langue multi-modèle et workflow.
4. `data/ocr-index.json` : Bourdah 78 image-only (OCR faible), Bourdah 87 image-only (cover), Barhout 1 transcription manuelle limitée aux éléments de couverture.
5. `tests/ocr-index.test.js` : tests des deux pages image-only et de la transcription manuelle/provenance/hash.

## CI

- Run 382 / 46554805803 sur le head de workflow/scripts/doc avant les dernières modifications d’index/tests : Quality `check`, lint, typecheck, **85/85 tests JS** PASS; OCR multi-corpus/helper/candidates/upload PASS; Android Debug build, archive/hash/artifact PASS.
- Les dernières modifications index/tests ont déclenché une validation final-head distincte; ne pas déclarer son résultat avant la fin des jobs.
- Tests locaux non exécutés (repo distant via GitHub connector, pas de checkout local). Tests CI sont la source de validation.

## Gouvernance

PR #1 reste Draft, base `main`; branche de développement seule modifiée. Main, Production, merge et release APK restent protégés.
