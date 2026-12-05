# Cycle 79 — protection contre les rendus PDF asynchrones obsolètes

## Audit

- Branche de travail : `dev/pdf-text-reader`, head initial `e1ac27248bf4b6428c24b5d7c13cd2a7516bbd60`.
- PR #1 reste Draft, ouverte et non fusionnée; `main` est `93cc96b9`.
- La validation précédente a réussi : 187/187 tests JavaScript, OCR multi-document et Android Debug.
- Le lecteur contrôlait le document/page avant `await renderPage()`, mais ne revalidait pas la requête après le rendu asynchrone. Une navigation rapide pouvait donc laisser un ancien rendu ou son overlay arriver après le rendu de la nouvelle page.

## Correctif

- Ajout de `isCurrentPdfRenderRequest()` : validation du jeton de génération, document, page, mode image, vue active et rattachement du canvas.
- `renderImportedPdfCanvas()` attribue une génération à chaque rendu et vérifie la requête après l'import du module, après le rendu PDF.js et avant la superposition OCR.
- `renderPage()` dessine maintenant dans un canvas temporaire. Les pixels ne sont copiés dans le canvas visible qu'après une dernière vérification de génération.
- Le canvas temporaire est libéré dans `finally`; les ressources PDF.js restent nettoyées même pour un rendu devenu obsolète.
- Le callback de validation est optionnel pour préserver la compatibilité des autres appels à `renderPage`.

## Tests ajoutés

- Jeton valide accepté; document, page, génération, mode, vue ou canvas détaché rejetés.
- Ordre de contrôle : rendu hors écran, validation finale, copie vers le canvas visible.
- Vérification de la revalidation après `await` avant le dessin des zones OCR.

## Limites

Le rendu obsolète n'écrit plus sur le canvas visible, mais son calcul PDF.js n'est pas annulé au milieu de l'opération. Il termine sur le canvas temporaire puis libère ses ressources. Une annulation native de `RenderTask` pourra être ajoutée si les tests sur appareils montrent une pression CPU/mémoire significative.

Aucun PDF source, texte OCR, correction manuelle ou index documentaire n'est modifié.
