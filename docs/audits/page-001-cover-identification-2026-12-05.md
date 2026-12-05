# Audit des pages 1 — identification des couvertures

Date : 2026-12-05. Les trois images de page 1 ont été récupérées directement depuis la branche dev/corpus-source-audit-cycle107 et affichées.

| Ouvrage | Image | Git blob SHA | Constat visuel |
|---|---|---|---|
| Al-Burda et qasidas associées | `assets/bourda/001.jpg` | `31d6240339387e1a2b1b3c6550095cf2d2829dae` | Couverture illustrée, titre de recueil et mention des qasidas. Pas une page de vers. |
| Sirr Idrissiya | `assets/idrissiya/001.jpg` | `f807e603136b0367fa3bf623cd7a44a9f1aadc93` | Couverture du livre sur les noms idrissides, avec nom d'auteur et date. Pas une page de transcription du corps. |
| Samsam Barhout / Celcelutiya | `assets/barhout/001.jpg` | `a5387c195e0d5ddb8a4acd581ce87753afde63a7` | Couverture « CELCELUTIYE DUASI ». Pas une page de vers. |

## Décision

Les trois éléments sont classés comme couvertures (`pageType=cover`). Ils restent inventoriés comme images de source, mais ne doivent pas être comptés comme pages poétiques à transcrire ni comme pages validées. Les numéros d'image et les numéros de pages imprimées du corps doivent rester distincts.

Aucun texte de couverture n'est présenté comme transcription du poème. Aucune page n'est passée au statut `validated`.