# Inventaire des sources — cycle du 5 décembre 2026

## Dépôt GitHub

Branche examinée : `dev/corpus-source-audit-cycle107`.

Le Git tree contient les 187 images de pages annoncées :
- Al-Burda / qasidas associées : 87 fichiers `assets/bourda/NNN.jpg`
- Sirr Idrissiya : 66 fichiers `assets/idrissiya/NNN.jpg`
- Samsam Barhout / Celcelutiya : 34 fichiers `assets/barhout/NNN.jpg`

Le dépôt contient aussi 34 rendus de travail plus grands pour Barhout :
`data/ocr/barhout/page-01.jpg` à `page-34.jpg`.
Ils doivent être traités comme des rendus de consultation/contrôle, sans présumer qu'ils remplacent le fichier source natif du livre. Pour les pages 2 à 5, ils permettent une lecture visuelle plus détaillée que les miniatures `assets/barhout`.

Le seul PDF repéré dans le Git tree est `assets/technique.pdf` (12 896 270 octets). Aucun DOCX ni PDF explicitement identifié comme scan source intégral des trois ouvrages n'est présent dans ce tree.

## Documents de la Library

La recherche de fichiers antérieurs a retrouvé :
- `Al Bourda.docx` (32 890 octets) : le contenu indexé annonce l'introduction, Al-Burda (161 vers plus vers additionnels), Al-Mudariyya (41 vers) et Al-Muhammadiyya (16 vers), ainsi qu'un commentaire. Cette déclaration décrit le DOCX, pas une validation par les 87 images.
- `Sorr Idrissiya.docx` (96 130 octets) : le contenu indexé annonce une transcription arabe sur 66 pages. L'extraction présente des anomalies de pagination, des caractères et chiffres parasites, des répétitions et des passages OCR à confronter aux images. Le DOCX reste une source de travail non certifiée.

Ces deux documents sont dans la Library, pas dans le dépôt GitHub. Leur contenu n'est pas copié ici.

## Avancée visuelle — Barhout page 2

Deux rendus ont été affichés et comparés :
- `assets/barhout/002.jpg`, blob `1662c497a6a57aae679b55c22cc445c68fcc2f77`
- `data/ocr/barhout/page-02.jpg`, blob `2c95bac5161eb12c591029ec4277e20f0859010a`

Les quatre lignes arabes ont été relevées dans leur ordre visuel et enregistrées dans `docs/reviews/barhout-page-002-review.md`. Le registre marque la page comme transcrite et comparée, mais non validée : les signes vocaliques et détails calligraphiques exigent une seconde relecture indépendante.

## Règle de statut

Aucune page n'est déclarée validée par le seul fait qu'une image, un DOCX, une couche PDF ou un candidat OCR existe. La validation finale exige une transcription complète, une comparaison visuelle documentée et la résolution explicite des segments incertains.

## Limites du cycle

- Aucun original PDF natif intégral des trois livres n'a été retrouvé dans le Git tree.
- Les DOCX de la Library sont disponibles comme sources textuelles, mais ne remplacent pas la confrontation page/image.
- Aucun changement de `main`, aucun déploiement Production et aucune Release APK.
