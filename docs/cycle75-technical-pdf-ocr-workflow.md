# Cycle 75 — OCR expérimental du Kashkūl technique (workflow)

## Objectif

Permettre de lancer une reconnaissance OCR expérimentale d'une page précise du PDF source `assets/technique.pdf` (216 pages), sans intégrer automatiquement le résultat au corpus.

## Fonctionnement

- Le workflow manuel accepte désormais `technique` dans le sélecteur de document.
- `pdfinfo` vérifie que le PDF source existe et contient exactement 216 pages.
- `pdftoppm` rend uniquement la page demandée à 180 DPI; aucune conversion des 216 pages en mémoire ou en fichiers n'est effectuée.
- La rotation automatique est désactivée pour ce PDF, car Poppler respecte déjà l'orientation déclarée par la page. Une rotation explicite reste possible.
- Tesseract compare les variantes de prétraitement et les modes PSM existants, avec les langues `ara`, `ara+eng` ou `ara+fra`.
- L'artifact contient le candidat JSON et l'image source rendue.

## Provenance et intégrité

Chaque candidat technique contient `sourcePdf.path`, `sourcePdf.page` et `sourcePdf.sha256`, en plus du hash de l'image et du texte OCR. Le texte reste brut, marqué `needsHumanReview=true`; aucune écriture n'est faite dans `data/ocr-index.json`. La validation visuelle et la correction humaine restent obligatoires avant toute intégration.

## Utilisation

Dans GitHub Actions, lancer **Reader quality and Android debug APK** via `workflow_dispatch`, choisir `technique`, saisir une page de 1 à 216 et sélectionner la langue. Les pages de tableaux, chiffres et schémas doivent être examinées visuellement; un score OCR élevé n'est pas une validation documentaire.

## Limites

Le rendu de page PDF et Tesseract restent exécutés sur le runner CI pour produire des candidats d'analyse. L'application Android conserve son OCR local à la demande. Aucun secret, service payant, déploiement, signature Release ou changement de Production n'est requis.
