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

## État validation

Le code est commit sur `dev/pdf-text-reader`; la validation Quality/OCR/Android de final-head doit être vérifiée avant de déclarer le cycle clos. Main, Production, merge et releases restent intacts.
