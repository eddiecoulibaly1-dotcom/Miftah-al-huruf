# Revue documentaire — Samsam Barhout / Celcelutiya, page 2

- Image: `assets/barhout/002.jpg`
- Git blob SHA: `1662c497a6a57aae679b55c22cc445c68fcc2f77`
- État: inspection visuelle effectuée ; transcription arabe non réalisée ; page non validée.

## Constat visuel

L'image montre un cartouche calligraphié en arabe et deux couplets arabes (quatre hémistiches visibles). Le texte latin rouge sous chaque couplet est une traduction turque. L'entrée correspondante de `data/ocr-index.json` provient de la couche texte PDF turque (`tr-Latn`) : elle ne constitue pas une transcription du texte arabe.

## Décision de fiabilisation

- Ne pas recopier ni rétro-traduire le turc en arabe.
- Conserver la traduction turque dans sa couche linguistique distincte.
- Ne pas enregistrer de transcription arabe candidate tant que les lettres, signes et diacritiques ne sont pas lisibles.
- Garder `transcriptionStatus=needs_transcription`, `comparisonStatus=visual_inspection_only` et `validationEvidence=null`.

## Travail requis

Obtenir la page 2 du PDF source en résolution originale (ou un scan sans réduction), transcrire les quatre hémistiches ligne par ligne, puis comparer chaque mot et signe avec l'image. La page ne pourra être validée qu'après cette comparaison documentée.
