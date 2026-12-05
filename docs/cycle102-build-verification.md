# Cycle 102 — vérification indépendante de l'artefact Android

Référence contrôlée le 3 décembre 2026 : branche `dev/pdf-text-reader-cycle102`, commit `7a0c15b7b46a37feb9a932425466ef7e92ee5c43`.

## Exécutions GitHub Actions

- Reader quality / Android Debug : run `47185396317`, conclusion `success`.
- Build Android APK : run `47185396308`, conclusion `success`.
- Les jobs `quality`, `ocr-validation` et `android-debug` sont terminés avec succès.
- Le job qualité a exécuté `npm run check`, `npm run lint`, `npm run typecheck` et `npm test`.

## Artefact APK

- Artifact ID : `15763798622`.
- Nom : `Miftah-al-Huruf-1.0.0-APK`.
- Archive ZIP : 28 599 457 octets.
- SHA-256 de l'archive ZIP : `c51aabb24939eecdcb0534c7eb421ae052465f3dee702603c364a675bd0bbc20`.
- APK Debug : `Miftah-al-Huruf-1.0.0-debug.apk`, 29 657 392 octets.
- SHA-256 de l'APK, comparé au fichier .sha256 inclus dans l'archive : `74602cdd6c2a910a38c0d75ff9a65a1025a07a8d0bb2aaa344361155b4c22f0b`.

L'archive a été téléchargée depuis l'artefact GitHub, extraite et contrôlée localement. Le digest GitHub de l'archive correspond au SHA-256 recalculé. Le SHA-256 APK recalculé correspond à son manifeste inclus.

## Portée et limites

Il s'agit d'un APK **Debug**, pas d'un APK Release signé. La réussite CI confirme les contrôles automatisés et la construction ; elle ne remplace pas un essai manuel sur téléphone (rendu PDF, OCR arabe/français, sélection, RTL, stockage et fonctionnement hors connexion). Aucun merge vers `main`, déploiement Production ou signature Release n'a été effectué.
