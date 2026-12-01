# Cycle 41 — OCR couleur Bourdah page 78

Date : 1 décembre 2026. Branche `dev/pdf-text-reader`. Ce cycle améliore l'exploration OCR des scans colorés, mais n'intègre aucune transcription de page 78.

## Source et expérimentation

- Scan : `assets/bourda/078.jpg`, 536×758 px, 67 093 octets.
- SHA-256 : `7e0caa5e4b84505eba6b854965fc59d032ae8844513411d36f3de8f186d6172d`.
- Canaux R/G/B Otsu et masques HSV testés localement avec Tesseract 5.5.0. Meilleure candidate : red-channel Otsu PSM 6, moyenne 38,9%, médiane 40%, 37 tokens, 26 sous 55%, 18 sous 40%. Green-mask PSM 6 : 38,8%, 101 tokens, 76 sous 55%, 57 sous 40%, très bruitée.
- Décision : OCR insuffisant, image-only, aucune correction/paraphrase ou transcription religieuse ajoutée.

## Code

- Option `--color-variants` génère 7 variantes supplémentaires : red/green/blue channel Otsu, saturation-mask, blue/green/red-magenta hue masks.
- Cadrages top/left/right paramétrables et enregistrés dans les métadonnées de candidate.
- Workflow CI PR active les variantes page 78 et retire 12% du bord gauche décoratif; Barhout 1 garde le pipeline standard.
- 2 tests Python couvrent activation, méthodes, provenance/crops, et validation de ratios.

## Validation finale — Run 392

- Run 391 a échoué au Python import sur une parenthèse fermante manquante dans l’option CLI `--color-crop-right`. Correction commit `ddc707d321b2fbba10c49a98e111ddcd7c2667d1`; Run 391 annulé par concurrency après correction.
- Run 392 / `46562411381` : **tous les jobs PASS**. Quality (check/lint/typecheck, 87/87 tests JS), OCR helper/workflow + **12/12 tests Python**, candidates OCR (Bourdah78 color variants + Barhout1), Android Debug `assembleDebug`, checksum/ZIP et artifact upload.
- OCR page 78 : 38 candidates. Meilleur gray Otsu crop 6,5%, PSM4 : 42,5%/47%/45 tokens, 29 <55%, 19 <40%. Color blue-mask PSM6 : 41,3%/51%/11 tokens, 6 <55%, 5 <40%. Les variantes couleur n’améliorent pas la couverture; page 78 reste image-only.
- Barhout1 : 24 candidates, meilleure confiance 92% pour un seul token; candidate plus complète 61,7%, 17 tokens. La transcription de couverture déjà indexée reste inchangée.
- Artifact OCR ZIP 131 080 octets; SHA-256 `9e5a0b55cdb82e2c8d…` (digest exact à vérifier depuis le fichier téléchargé). APK Debug 29 543 616 octets; SHA-256 `5513bffd4003d5c212639a18d7b6693a17564f068849c1d10a47a7c4675eb351`. APK ZIP 28 485 902 octets; SHA-256 `32e64880894721c3ea99d1053358c32f89b8f6a157111c67f47de17fc59523da`.
- Branche head après le code : `ddc707d321b2fbba10c49a98e111ddcd7c2667d1`. Main/Production intactes; PR #1 Draft, aucun merge/release.
