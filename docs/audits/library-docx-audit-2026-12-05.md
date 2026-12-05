# Audit des DOCX de référence — 2026-12-05

## Al Bourda.docx

- Fichier Library retrouvé : `Al Bourda.docx`.
- Le contenu indexé annonce un document de 73 pages physiques, comprenant couverture, introduction, poèmes et commentaire.
- Il annonce séparément 161 vers d'Al-Burda, 41 vers d'Al-Mudariyya et 16 vers d'Al-Muhammadiyya.
- L'extraction texte consultée montre des caractères arabes mal ordonnés/décomposés et des signes vocaliques dispersés dans plusieurs vers. Elle ne doit donc pas être injectée comme texte fiable sans comparaison avec le scan de chaque page.
- Les trois qasidas doivent rester des unités distinctes dans l'alignement; le décompte annoncé par le document est une métadonnée de travail, pas une preuve de complétude.

## Sorr Idrissiya.docx

- Fichier Library retrouvé : `Sorr Idrissiya.docx`.
- Le parseur expose 35 pages physiques dans l'extrait consulté, tandis que les en-têtes internes du document portent des numéros imprimés allant jusqu'à 66. La pagination physique du DOCX, la pagination imprimée et les numéros d'images du dépôt sont donc trois repères différents.
- Le texte extrait contient des caractères arabes et des erreurs d'extraction ponctuelles. Il doit être aligné avec les pages imprimées avant toute correction de transcription.
- L'image `assets/idrissiya/005.jpg` (blob `129a4bd960e0e6c3fc5012045aa8b29e76492a84`) utilise l'écriture arabe. La langue exacte et sa correspondance avec le DOCX ne sont pas encore déterminées; l'ancienne mention « alphabet latin » est retirée.

## Conséquence documentaire

Aucun de ces DOCX ne constitue à lui seul une preuve de comparaison visuelle. Les transcriptions qu'ils contiennent restent des sources candidates. Chaque page doit être reliée à (1) un fichier image source, (2) un numéro imprimé identifié, (3) un segment textuel précis, puis contrôlée visuellement. Les incertitudes doivent rester visibles dans le registre.
