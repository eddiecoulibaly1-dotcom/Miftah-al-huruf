# Cycle 101 — inventaire vérifiable de la couverture OCR

Audit calculé directement depuis `data/ocr-index.json` sur `dev/pdf-text-reader-cycle101`.

| Corpus | Pages source | Texte indexé | Pages sans texte |
|---|---:|---:|---|
| La Bourdah | 87 | 85 | 78, 87 |
| Noms Idrīsiyya | 66 | 65 | 66 |
| Barhout / Celcelutiye | 34 | 34 | aucune |
| **Total** | **187** | **184** | **3** |

La couverture signifie uniquement qu'une chaîne de texte est présente dans l'index. Elle ne constitue pas une validation linguistique ou religieuse. Les transcriptions OCR restent candidates tant qu'une personne ne les a pas vérifiées sur le scan ou le PDF original.

## Nature des sources

- Barhout : 33 pages possèdent une couche texte PDF native; la couverture est une transcription manuelle identifiée séparément.
- La Bourdah et Idrīsiyya sont principalement des pages-image dans l'index. Les pages sans texte restent explicitement signalées et ne reçoivent aucun texte inventé.
- Le PDF technique embarqué est `assets/technique.pdf`; l'inventaire de son extraction doit rester distinct de ces trois corpus.

## Contrôle automatisé

`tests/ocr-index-integrity.test.js` vérifie le nombre de pages, leur ordre, les trois lacunes actuelles et la distinction entre texte natif, OCR et transcription manuelle. Si le corpus évolue, les attentes doivent être mises à jour après examen de la source, pas en remplissant automatiquement les pages vides.
