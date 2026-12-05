# Cycle 78 — géométrie OCR dans le lecteur

## Objectif
Relier les incertitudes du texte OCR à leur emplacement sur la page PDF originale, sans modifier le texte source.

## Implémentation
- `normalizeOcrWordGeometry` convertit les boîtes Tesseract (`bbox.x0/y0/x1/y1`) en coordonnées normalisées de page.
- `sanitizeOcrWordGeometry` limite les données persistées à 5 000 mots par page, rejette les boîtes invalides et conserve l'ordre fourni par le moteur.
- Les résultats OCR de PDF importés et d'images du corpus sauvegardent `wordGeometry` dans IndexedDB.
- La projection des pages, les backups OCR et les corrections manuelles conservent les métadonnées de géométrie sans les appliquer au texte corrigé.
- En mode PDF original, les boîtes des mots à confiance inconnue ou inférieure à 55 % sont superposées au canvas. Les coordonnées normalisées s'adaptent à la taille d'affichage du canvas.

## Limites explicites
- Les boîtes reflètent la segmentation et l'ordre de Tesseract; elles ne certifient pas l'exactitude linguistique.
- Les coordonnées sont relatives au canvas exact envoyé au moteur OCR. Les pages PDF importées gardent le même ratio de page; aucun recalcul à partir de coordonnées de scan tiers n'est supposé.
- La détection des tableaux, la reconstruction des colonnes et l'édition mot par mot restent hors de ce cycle.
- Les candidats religieux et techniques demeurent à vérifier humainement. Aucun texte n'est corrigé, paraphrasé ou réordonné automatiquement.

## Tests
- Normalisation, clipping, ordre, confiance et rejet des boîtes dégénérées.
- Assainissement avant projection/backup.
- Conservation de la correction manuelle lors d'une nouvelle passe OCR.
- Vérification de l'intégration OCR et du rendu de la superposition dans le lecteur.