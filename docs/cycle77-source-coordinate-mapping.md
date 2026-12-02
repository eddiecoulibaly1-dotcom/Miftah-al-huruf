# Cycle 77 — Coordonnées OCR remappées vers le scan source

## Objectif

Permettre l'inspection visuelle des mots OCR sur l'image source sans confondre les coordonnées de l'image prétraitée avec celles du scan d'origine. Cette base pourra servir à une future superposition dans le lecteur, après validation de l'interface.

## Changements

- Ajout de `build_variant_to_source_matrix()`, qui calcule une transformation affine depuis les pixels de la variante reconnue vers les pixels de l'image source.
- La transformation prend en compte les rotations de 0°, 90°, 180° et 270°, le recadrage supérieur/latéral et l'agrandissement.
- Ajout de `transform_bbox_to_source()`, qui transforme les quatre coins d'une boîte, calcule son rectangle englobant, le borne aux dimensions du scan et produit aussi des coordonnées normalisées entre 0 et 1.
- Chaque mot conserve toujours sa boîte d'origine dans `bbox` (espace de la variante). Lorsque la transformation est connue, il reçoit en plus `sourceBbox` et `sourceBboxNormalized`.
- Chaque candidat documente `sourceImageDimensions`, `sourceImageCoordinateSpace` et `variantToSourceMatrix`.
- Les mots sans géométrie valide ne reçoivent aucune boîte inventée.

## Convention mathématique

La matrice est stockée sous la forme `[a,b,c,d,e,f]` avec :

`x_source = a*x_variant + c*y_variant + e`

`y_source = b*x_variant + d*y_variant + f`

Les coordonnées représentent les bords continus des pixels. Les boîtes sont transformées par leurs quatre coins, puis arrondies vers l'extérieur et limitées à l'image source.

Pour un candidat du Kashkūl, l'image source est le rendu Poppler de la page PDF à 180 DPI. Les coordonnées ne sont pas des points PDF. Une superposition directe dans PDF.js nécessitera une transformation supplémentaire basée sur la taille et la rotation de la page PDF.

## Intégrité et limites

- Le texte OCR brut, son hash, les scores et l'ordre de sortie Tesseract restent inchangés.
- Aucun réordonnancement RTL, assemblage de ligne, reconstruction de tableau ou correction du texte n'est effectué.
- Les coordonnées source sont des métadonnées d'inspection, pas une validation de la reconnaissance.
- Les candidats restent `needsHumanReview=true` et ne sont jamais intégrés automatiquement dans l'index du corpus.

## Tests

- Mapping d'une boîte issue d'un recadrage et d'un agrandissement 2×.
- Rotations 0°, 90°, 180° et 270°.
- Coordonnées normalisées.
- Rejet des rotations/échelles invalides, des transformations non finies et des boîtes hors image.
- Vérification que les coordonnées source ne sont ajoutées que lorsqu'une transformation explicite est fournie.

## Intégration CI du Kashkūl

- Le workflow Pull Request exécute maintenant aussi un candidat OCR ciblé pour la page 50 de `assets/technique.pdf`, avec `ara+fra`.
- Le PDF est vérifié à 216 pages, seule la page 50 est rendue à 180 DPI, et le candidat conserve le SHA-256 du PDF source.
- Le résultat reste un artifact de revue humaine; il n'est pas écrit dans l'index OCR.
