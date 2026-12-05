# Cycle 81 — sélection de l'occurrence OCR exacte

## Objectif
Quand plusieurs occurrences d'un même mot apparaissent sur une page, toucher une zone OCR doit conduire à l'occurrence correspondante, et non systématiquement à la première.

## Modifications
- `findExactOCRTokenRange(text, token, occurrenceIndex)` sélectionne une occurrence littérale indexée à partir de zéro.
- Les limites de token sont contrôlées avec les catégories Unicode lettres, marques, chiffres et soulignement. Un token ne correspond pas à une sous-chaîne intégrée dans un autre mot.
- Le lecteur compte les occurrences identiques dans l'ordre des boîtes OCR, y compris les occurrences dont la confiance est supérieure au seuil d'affichage.
- Le mode texte met en évidence l'occurrence correspondante, conserve les marques d'incertitude et fait défiler le lecteur jusqu'au résultat.
- Si la correspondance exacte n'existe pas dans le texte affiché (notamment lorsqu'une correction manuelle a remplacé le texte OCR), le lecteur l'indique explicitement. Il ne normalise, ne corrige et ne réécrit jamais la source.
- Le choix est réinitialisé à chaque changement de page/document.

## Validation
- Tests de recherche arabe/latin, occurrences répétées, limites Unicode, casse et absence de normalisation.
- Tests d'accessibilité vérifiant l'association boîte OCR → occurrence indexée → retour visuel et défilement.
- CI GitHub Actions : `npm run check`, `npm run lint`, `npm run typecheck`, `npm test`, OCR et APK Debug PR.

## Intégrité
Aucun PDF, index OCR, texte religieux/technique ou correction manuelle n'est modifié. Les correspondances exactes servent uniquement à la navigation et à la mise en évidence.
