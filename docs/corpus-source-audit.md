# Audit de provenance — corpus Miftah al-Huruf

Date: 2026-12-04  
Branch: `dev/corpus-source-audit-cycle107`

## Inventaire des images versionnées

| Ouvrage | Images présentes | Source textuelle repérée | État de vérification |
|---|---:|---|---|
| Al-Burda (avec Al-Mudariyya et Al-Muhammadiyya) | 87 | `Al Bourda.docx` dans la bibliothèque; transcription/poèmes déclarés dans le document | Aucune correspondance page-image démontrée |
| Sirr Idrissiya | 66 | `Sorr Idrissiya.docx` et `data/idrissiya-manual-transcription.json` | 66 entrées de transcription déclarées; aucune validation visuelle systématique. Page 5 : divergence signalée après comparaison par l'utilisateur |
| Samsam Barhout / Celcelutiya | 34 | `data/djaldjaloutiya-manual-transcription.json` | Transcription longue d'une entrée, sans alignement démontré aux 34 images. L'index contient aussi du texte turc extrait du PDF, pas une transcription arabe vérifiée |

Total inventorié : **187 images**. Pages validées mot à mot avec preuve visuelle dans cet audit : **0**.

## Limites observées

- Le texte extrait de `Sorr Idrissiya.docx` présente des artefacts de conversion (caractères, balises de pagination, variantes orthographiques); il ne peut pas être promu automatiquement au rang de transcription exacte.
- Le fichier Al-Bourda repéré dans la bibliothèque annonce plusieurs ensembles de poèmes, mais l'extraction disponible ne prouve pas l'alignement de ses pages aux 87 images du dépôt.
- Pour Barhout, une transcription fournie par l'utilisateur est présente, mais elle ne fournit pas de segmentation vérifiable par image. Le contenu turc issu de la couche texte PDF ne doit pas être confondu avec l'arabe original.
- Aucun OCR, texte DOCX ou texte fourni ne constitue à lui seul une preuve de comparaison visuelle.

## Protocole de validation

Chaque page garde un statut distinct : transcription existante, comparaison à effectuer, divergence à examiner, ou validation avec preuve. Le registre `data/transcription-progress.json` est la source de suivi. Une page ne peut devenir `validated` que si une preuve de comparaison visuelle est consignée. Les mots incertains doivent rester explicitement marqués, jamais devinés.

## Travail effectué dans ce cycle

- Inventaire récursif des images du dépôt et repérage des fichiers de transcription.
- Création du registre page par page pour les 187 images.
- Ajout de tests empêchant de compter comme validée une page sans preuve.
- Aucun contenu arabe n'a été réécrit ou normalisé pendant cet audit.
