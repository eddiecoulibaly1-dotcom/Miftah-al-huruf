# Cycle 83 — historique et restauration des corrections manuelles

## Objectif
Permettre de corriger une transcription sans perdre les versions précédentes, tout en conservant séparément le texte OCR/source.

## Implémentation
- Historique IndexedDB pour les pages du corpus (Bourdah, Idrīsiyya, Barhout) et les PDF importés.
- Chaque snapshot contient le texte manuel exact, le texte source de référence, la date et le type d'action.
- Historique limité aux 20 dernières versions par page; les entrées malformées, trop longues ou datées de manière invalide sont ignorées à l'import.
- Le lecteur affiche un panneau repliable « Historique des corrections » et permet de restaurer une version antérieure.
- Restaurer ou effacer une correction archive la version active; le texte OCR brut et les géométries OCR restent séparés.
- Le backup JSON du corpus transporte les historiques via pageOCR; les corrections de PDF importés restent dans la base locale IndexedDB avec leur document.

## Intégrité
- Aucune normalisation Unicode, suppression d'espaces, correction automatique, paraphrase ou reconstruction n'est appliquée aux textes.
- Une restauration ne change pas le champ text (source OCR) pour le corpus; pour les PDF importés, le texte source original est conservé dans originalText.
- Les historiques sont locaux à l'appareil et ne sont pas synchronisés à distance.

## Tests
- Tests de sanitisation et de limite des 20 snapshots.
- Tests IndexedDB: deux versions successives, restauration, effacement sans perte de la source et rejet d'un index invalide.
- Exécuter npm run check, npm run lint, npm run typecheck et npm test.
