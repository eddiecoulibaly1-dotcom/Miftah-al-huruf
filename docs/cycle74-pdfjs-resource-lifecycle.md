# Cycle 74 — cycle de vie des ressources PDF.js

Date : 2 décembre 2026

## État audité avant modification

- Dépôt : `eddiecoulibaly1-dotcom/Miftah-al-huruf`
- Branche de travail : `dev/pdf-text-reader`
- Head initial : `297763de8679e811efce72bb18899f2669a90def`
- `main` : `93cc96b9ee65f8d6fcd57d9076ce34607fd9365b`
- Pull Request #1 : ouverte, Draft, non fusionnée; branche sans retard sur `main`.
- Le dernier CI disponible sur le head initial avait réussi (Quality, OCR et Android Debug).

## Audit du PDF technique original

Le fichier Kashkūl présent dans la Bibliothèque a été matérialisé pour contrôle local, sans être modifié.

- 216 pages; 12 896 270 octets; PDF 1.5; non chiffré.
- SHA-256 source : `b7964a0cca6b57f0fc8cba5c6abbad5c5e2f6d8fef72cfb13e8ac55c4eb45f57`.
- Extraction Poppler : 74 pages renvoient au moins un caractère, mais seules 3 pages contiennent au moins 40 caractères extractibles.
- Les pages 50 et 51 sont des scans manuscrits avec tableaux, nombres et symboles. La couche texte native n'est pas exploitable pour ces pages.

### Essais OCR exploratoires — pages 50 et 51

Tesseract 5.5.0, rendu 180 DPI, prétraitement Adaptive Gaussian 51/17 :

| Page | Langues / PSM | Confiance moyenne | Mots | Mots sous 55 % |
|---|---|---:|---:|---:|
| 50 | ara+fra / 6 | 42,8 % | 38 | 23 |
| 50 | ara+fra / 11 | 45,7 % | 43 | 27 |
| 51 | ara+fra / 6 | 56,4 % | 47 | 23 |
| 51 | ara+fra / 11 | 52,6 % | 51 | 24 |

Même le meilleur score de la page 51 comporte près de la moitié des mots sous 55 % et des nombres/tableaux mal reconnus. Aucun candidat n'est ajouté au corpus. Les images originales restent la référence; aucune transcription, correction ou reconstruction de tableau n'est inventée.

## Correctif réellement implémenté

L'audit du code a montré que plusieurs chemins appelaient `PDFDocumentProxy.destroy()` sans attendre sa promesse. De plus, un échec de `page.cleanup()` pouvait masquer une erreur d'extraction et interrompre le traitement.

- `cleanupPdfPageSafely()` isole les exceptions de nettoyage de page.
- `safelyDestroyPdfResource()` attend la destruction asynchrone du worker/document et contient les rejets de nettoyage.
- `openPdfDocumentSafely()` détruit le `PDFDocumentLoadingTask` si l'analyse échoue avant la création du document proxy.
- Import, reprise, rendu d'une page et OCR attendent désormais la libération des ressources PDF.js dans leurs blocs `finally`.
- Les checkpoints de texte, les pages, le PDF original et les corrections utilisateur ne sont pas modifiés par ce correctif.

## Tests ajoutés

Quatre tests unitaires vérifient le nettoyage de page, l'attente réelle de `destroy()`, la destruction du loading task sur échec de parsing et le transfert de propriété du document proxy. Un test d'intégration structurel vérifie que tous les chemins du lecteur utilisent ces helpers et n'appellent plus directement les méthodes de nettoyage non attendues.

La validation complète (check, lint, typecheck, tests, OCR CI et Android Debug) est déclenchée par le commit de ce cycle. Les résultats seront consignés après leur achèvement.
