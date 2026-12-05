# Audit ciblé — séparation des langues du corpus Barhout

Date : 2026-12-05
Branche : `dev/corpus-source-audit-cycle107`

## Constat établi depuis `data/ocr-index.json`

- 34 enregistrements sont présents pour Barhout.
- La page 1 est une transcription manuelle de couverture en alphabet latin (`tr-Latn`), pas le corps arabe.
- Les pages 2 à 34 sont extraites de la couche texte native du PDF, déclarées `tr-Latn` et `ltr`.
- Ces 33 pages constituent du texte turc de traduction/transmission. Elles ne sont pas la transcription arabe imprimée.
- Le fait que l'index contienne 34 champs `text` non vides ne signifie donc pas que 34 pages arabes sont transcrites.

## Correction du lecteur

La fonction de couverture OCR du lecteur compte désormais comme « candidat arabe » uniquement les entrées RTL explicitement marquées `ara` et contenant des caractères arabes. Les couches PDF turques sont comptées séparément comme traductions ; le texte latin de couverture est également séparé.

Aucune donnée turque n'est supprimée ni réécrite. Aucune transcription arabe n'est inventée.

## Contrôle de régression ajouté

`tests/barhout-language-separation.test.js` vérifie :
- les 34 pages référencées ;
- la séparation de la couverture ;
- les 33 couches PDF turques ;
- l'absence de caractères arabes dans ces couches ;
- la règle de comptage du lecteur.

## Limite restante

Les images originales des pages 2 à 34 doivent toujours être retranscrites en arabe, ligne par ligne. Ce correctif d'interface évite un faux indicateur de couverture, mais ne constitue pas une transcription des pages.

Aucune page n'est déclarée validée par ce changement.
