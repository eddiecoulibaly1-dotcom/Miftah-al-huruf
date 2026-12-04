# Cycle 84 — Correction manuelle d’un mot OCR

## Objectif
Permettre une correction littérale, mot par mot, dans les transcriptions du corpus et les PDF importés, sans réécrire le reste de la page ni altérer le texte OCR original.

## Implémentation
- Sélection d’un seul mot dans le champ de transcription (offsets UTF-16 natifs des champs texte).
- Remplacement exact, sensible aux caractères et aux diacritiques, sans normalisation ni correction automatique.
- Prise en charge des caractères Unicode arabes/français, des marques diacritiques, des chiffres, apostrophes et traits d’union.
- Refus des sélections multi-mots, des plages périmées et des remplacements multi-mots.
- Sauvegarde via les mécanismes existants IndexedDB/local backup et historique des corrections.
- Protection contre l’application d’une sélection à une autre page ou à un autre document.
- Le scan et la transcription OCR brute restent inchangés; le résultat doit être comparé visuellement à la source.

## Réparation CI
Le run Android/qualité du commit précédent a échoué au lint : `correctionHistory` était référencé sans variable définie dans `savePageText`. La sauvegarde utilise désormais explicitement le tableau local `history`.

## Tests ajoutés
- Remplacement exact d’un mot arabe avec diacritiques.
- Offsets UTF-16 et occurrences répétées.
- Refus des plages périmées et des remplacements multi-mots.
- Intégration IndexedDB : plusieurs corrections successives, historique et restauration de la source OCR.

## Limites à valider
- La sélection tactile dans un textarea doit être testée sur un appareil Android réel.
- Le clavier Android peut varier selon la langue active; la correction reste protégée de l’autocorrection par `spellcheck=false` et `autocapitalize=off`.
- Aucune Preview n’est déployée et aucun APK Release n’est signé ou publié.

## Contrôles de branche
La CI de développement doit exécuter `npm run check`, `npm run lint`, `npm run typecheck`, `npm test` et produire uniquement un APK Android Debug. L’APK Debug sert aux essais; il ne constitue pas un release.

## Compatibilité du shell PWA et Android
L’audit a détecté que `app.js` était chargé comme script classique (nécessaire aux gestionnaires HTML inline) tout en contenant un import statique ES-module. L’import statique a été remplacé par un `import()` dynamique de `library-search.js`. Les deux workflows Android copient maintenant ce module dans `www/` et vérifient sa présence. Le cache du shell PWA passe à `miftah-reader-1.1.7`; le service worker conserve déjà `library-search.js` dans ses ressources obligatoires.


## Contrôle de régression du shell
Le test de shell vérifie que `app.js` ne contient aucun import statique, que `library-search.js` est chargé dynamiquement, qu’il est inclus dans le cache PWA et copié par les deux workflows Android.

Le build Android Debug et les contrôles réussis sur le commit précédent `3fad8cc` ne contiennent pas encore le correctif de shell PWA ajouté ensuite. Une nouvelle exécution doit être associée au head courant avant de considérer l’APK du cycle comme validé.
