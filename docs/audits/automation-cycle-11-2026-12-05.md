# Cycle d'automatisation — état du dépôt au 2026-12-05 16:30 UTC

## Périmètre et protection

- Dépôt : `eddiecoulibaly1-dotcom/Miftah-al-huruf`
- Branche de travail : `dev/corpus-source-audit-cycle107`
- HEAD observé avant ce cycle : `2cf634766d95d6b4ae507b927e003f578ae44048`
- Aucune écriture sur `main`, aucune fusion, aucun déploiement Production, aucune Release.

## Contrôle du registre

Le fichier `data/transcription-progress.json` inventorie trois ensembles : Al-Burda et les deux qasidas (87 images), Sirr Idrissiya (66), Samsam Barhout/Celcelutiya (34), soit 187 chemins attendus. Le registre annonce zéro page certifiée.

Les états de Barhout page 6 sont `transcribed` / `compared`, mais la fiche exige encore une seconde lecture indépendante ; elle n'est donc pas validée. La page 7 reste `in_progress` / `not_compared`. Les fragments des pages précédentes ne sont pas promus automatiquement.

## Nouvelle protection ajoutée

Fichier : `tests/transcription-register-integrity.test.js`

- vérifie les trois volumes et leurs nombres d'images ;
- vérifie les numéros de page consécutifs et les chemins d'image attendus ;
- vérifie l'unicité des 187 chemins ;
- vérifie la cohérence entre le compteur global des pages certifiées et les preuves page par page.

Commit : `165edf1aeb843a6f3a06c9c9cdd753742487f5e7`.

## CI observée

Dernier workflow disponible au moment de l'audit : run `47536800537`, SHA testé `2cf634766d95d6b4ae507b927e003f578ae44048`.

- OCR validation : succès.
- quality : échec à l'étape `npm test`.
- `npm run check`, `npm run lint`, `npm run typecheck` : succès.
- Android Debug : ignoré car le job qualité a échoué.

Ce workflow précède le commit `165edf1` ; il ne valide donc pas le nouveau test. Aucune exécution CI sur ce nouveau HEAD n'a été confirmée pendant cet audit.

## Limites documentaires

Les fichiers DOCX de la Library restent des transcriptions candidates. Les extraits indexés montrent des marqueurs de page et des caractères RTL/Unicode de contrôle mêlés au texte ; ils ne suffisent pas à certifier l'alignement ligne par ligne avec les scans. Aucun nouveau vers n'est ajouté à partir de ces seuls extraits.

## Suite

1. Obtenir le résultat complet de `npm test` pour le SHA `2cf6347` et corriger l'échec avant d'interpréter le nouveau test.
2. Effectuer la seconde lecture indépendante de Barhout page 6 avant toute validation.
3. Reprendre les pages suivantes uniquement depuis les rendus natifs lisibles.
4. Construire la correspondance image / numéro imprimé / pagination DOCX pour Al-Burda et Sirr Idrissiya.
