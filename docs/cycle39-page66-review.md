# Cycle 39 — audit et revue OCR Idrīsiyya page 66

**Date : 1 décembre 2026.** Branche de développement `dev/pdf-text-reader`, PR #1 Draft, aucune fusion ni action Production.

## État vérifié

- `main` demeure au commit `93cc96b9ee65f8d6fcd57d9076ce34607fd9365b`.
- La branche de développement était au commit `5c98eec4919c5da341bf1a4cba0a9a4d9450c0c3` au début de l’audit; page 41 est déjà intégrée avec provenance, hashes, RTL et 59 tokens sous 55% (32 sous 40%).
- Page 65 est déjà intégrée : 526 caractères, OCR haute résolution préflight, 83,1% moyenne, médiane 92%, 96 mots, 8 sous 55%, 6 sous 40%; dates et colophon restent explicitement non vérifiés.
- Inventaire actuel après pages 41 et 65 : 183/187 pages avec texte (97,9%). Pages vides : Bourdah 78 et 87, Idrīsiyya 66, Barhout 1.

## Revue page 66

- Scan dépôt : `assets/idrissiya/066.jpg`, 428×618, 22 832 octets.
- SHA-256 image : `bd9ad64a17dc23c49c8a792b47cf6c420fedd19e7898887884b7cc8a270539f7`.
- Git blob : `56cc0a9d462624b6b4932ed39f470db7f2686efa`.
- Inspection visuelle : image de couverture arrière, illustration dominante, avec quelques inscriptions arabes. Le titre visible ne doit pas être transcrit à la main dans l’index OCR sans validation.
- CI Tesseract 5.3.4 Arabic a généré 24 variantes. Le meilleur candidat plein-page est très pauvre : 43,5% moyenne, 38,5% médiane, 4 mots; 3 mots sous 55% et 3 sous 40%. Les variantes suivantes produisent davantage de fragments mais aucun texte complet exploitable.
- Des crops ciblés exécutés localement avec Tesseract 5.5.0 Arabic et agrandissement 4× restent incohérents; le meilleur score de crop (56,6%) ne correspond qu’à un fragment, pas à une transcription fiable.
- Décision : **conserver la page image-only, texte vide**. Aucun OCR incertain ni transcription manuelle n’est indexé. Les métadonnées de provenance et les indicateurs d’échec OCR sont ajoutés pour que le lecteur explique pourquoi cette page reste sans texte.

## CI / artifact OCR

- Run 370 — [Reader quality and Android debug APK](https://github.com/eddiecoulibaly1-dotcom/Miftah-al-huruf/actions/runs/46550309878), head `03de6ae47d3593d7c3bc1c97fee8666b7bf57ca6`.
- Quality : `npm run check`, ESLint, Typecheck, tests JS — PASS (80 tests).
- OCR : validation helper, chemin, candidates page 66 et upload — PASS.
- Android Debug : build, vérification ZIP, SHA-256 et artifact — PASS.
- Artifact candidates : 31 245 octets, SHA-256 `be68de26fdf7b626bd7ce941d5072b0fd008f49bd10ee652acbef08685fc0b7f`.

## Changements Cycle 39

1. Workflow OCR page 66 devient la cible par défaut pour traiter la dernière page Idrīsiyya non textuelle.
2. Test du workflow ajusté au nouveau défaut.
3. Index page 66 enrichi avec provenance, image hash/blob/dimensions, statut `image-only` et métriques d’échec OCR; texte demeure vide.
4. Test de régression vérifie cette classification et l’intégrité source.

## Prochaine priorité

Traiter les pages encore sans texte qui sont de vraies pages de contenu : Bourdah 78/87 et Barhout 1. Généraliser le workflow OCR pour choisir le livre et valider la plage/page et le chemin de scan; garder Idrīsiyya 66 comme couverture image-only. La validation sur téléphone (mode avion, recherche, RTL, sélection/copier, corrections locales) reste manuelle.
