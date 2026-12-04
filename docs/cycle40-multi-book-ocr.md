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

## CI finale — Run 389

- Commit validé : `5d85c08d252d3b9e9f5d4bfaa413cb3e7595163a`.
- Quality : check, lint, typecheck, **87/87 tests JavaScript** — PASS.
- OCR : validation helper/workflow, candidats Bourdah 78 + Barhout 1, sources uploadées — PASS.
- Android : `assembleDebug`, ZIP APK, SHA-256, artifact upload — PASS.
- APK Debug : 29 542 752 octets; SHA-256 `ae63b6dfc87374ac35dd603a0ca95150d1e31adad119909fc02ee0d3626715ae`.
- APK ZIP artifact : 28 485 135 octets; digest `sha256:f9468095b2ee477d12dc875b3c37ac1908eeca49cf4e27715c487ec54dc1c9bd`.
- OCR artifact : 126 682 octets; digest `sha256:a13779c6c71d62069d4c4532465fd81986bcdfd41edce0d5d887c63050b7e07`.
- APK artifact téléchargé/extrait : archive valide; hash du binaire identique au `.sha256`. Index embarqué : 187 entrées, 184 avec texte; pages 78/87/Idrīsiyya66 image-only; Barhout1 transcription manuelle de couverture et hash de texte validé.
- Tests locaux non exécutés (repo distant via GitHub connector, pas de checkout local); CI GitHub est la source de validation.

## Gouvernance

PR #1 reste Draft, base `main`; branche de développement seule modifiée. Main, Production, merge et release APK restent protégés.


## Cycle 41 — OCR couleur ciblé Bourdah 78 (1 décembre 2026)

- Audit initial : PR #1 Draft ouverte, branche `dev/pdf-text-reader` à `d834300a4382f7da516235d897178a7114457300`; Run 390 entièrement réussi (Quality, OCR candidates, Android Debug/APK). Main `93cc96b9ee65f8d6fcd57d9076ce34607fd9365b` intact; 260 commits ahead/0 behind; aucun merge/Production/release.
- Scan Bourdah 78 récupéré depuis l’artifact CI précédent : 536×758 px, 67 093 octets, SHA-256 `7e0caa5e4b84505eba6b854965fc59d032ae8844513411d36f3de8f186d6172d`. Revue visuelle confirme une page de poème en lignes colorées (bleu/vert/magenta) et une bordure décorative à gauche.
- Tesseract local 5.5.0 comparé sur canaux couleur et masques HSV. Meilleure candidate channel-red Otsu PSM 6 : moyenne 38,9%, médiane 40%, 37 tokens, 26 sous 55%, 18 sous 40%. Green hue-mask PSM 6 : moyenne 38,8%, 101 tokens mais 76 sous 55%/57 sous 40% et beaucoup de bruit. Aucun résultat suffisamment fiable; **aucune transcription n’est ajoutée**.
- Implémentation : OCR candidat optionnel `--color-variants`, 3 canaux R/G/B Otsu, masque saturation et masques hue bleu/vert/rouge-magenta; crops top/left/right paramétrables et conservés dans les métadonnées candidates. La page source n’est jamais modifiée; résultats restent bruts et human-review.
- Workflow `reader-ci.yml` : nouveaux inputs color mode et ratios; PR batch page 78 active color variants avec crop haut 6,5% et gauche 12% (retirer bordure), Barhout 1 reste grayscale/plain. Le mode manual dispatch permet d’activer les variantes/crops pour un autre scan.
- Tests : 2 régressions Python ajoutées (opt-in + 7 méthodes/crops/hash, ratios invalides). Python total attendu **12 tests**; JS inchangé. Final-head Run 392 : **Quality PASS (87/87 JS)**, OCR helper/workflow **12/12 tests Python PASS**, OCR batch candidates et Android Debug/APK — tous jobs PASS. Run 391 a été annulé après la correction de syntaxe CLI; Run 392 est la validation de référence.
- Couverture OCR reste **184/187 (98,4%)**. Bourdah 78 demeure image-only jusqu’à une transcription vérifiable. Prochaine priorité après résultats color : Idrīsiyya page 41, puis revue des corrections manuelles et test Android hors ligne.
