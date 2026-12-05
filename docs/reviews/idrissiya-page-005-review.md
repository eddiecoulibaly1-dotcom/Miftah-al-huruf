# Revue ciblée — Sirr Idrissiya, page 5

Date du contrôle : 2026-12-05
Branche : `dev/corpus-source-audit-cycle107`

## Sources examinées

- Image originale versionnée : `assets/idrissiya/005.jpg`
- Blob Git de l'image : `129a4bd960e0e6c3fc5012045aa8b29e76492a84`
- Texte candidat structuré : `data/idrissiya-manual-transcription.json`, objet `pages[page=5]`
- Transcription OCR communiquée dans la conversation par l'utilisateur : début « سس سيت برو سيمود... »

## Constat de comparaison visuelle

L'image du dépôt a été récupérée et affichée. Elle montre une page arabe continue, avec un paragraphe commençant par la fin d'une phrase sur le relèvement d'Idrīs, puis le récit relatif à la période précédant l'envoi du Prophète ﷺ et à la bataille du Fossé.

La transcription communiquée par l'utilisateur commence par une suite de caractères manifestement corrompue (« سس سيت برو سيمود... ») qui ne reproduit pas les mots lisibles au début de la page. Elle comporte aussi de nombreuses substitutions de lettres et des mots incohérents. Elle ne doit donc pas être injectée comme texte de lecture de référence.

Le texte candidat extrait du DOCX et conservé dans le JSON suit globalement le même passage narratif, mais il contient des artefacts de conversion, notamment la balise littérale `<PARSED TEXT FOR PAGE: 3 / 35>` insérée au milieu du texte, des espacements/graphies dégradés et des caractères de liaison rendus sous forme « األ... ». Cette extraction n'est pas une preuve d'exactitude mot à mot. Elle doit rester une candidate non vérifiée.

## Décision de qualité

- `transcriptionStatus`: `needs_revision`
- `comparisonStatus`: `discrepancy_found`
- `validationEvidence`: aucune
- Page validée : **non**

Aucun mot n'a été corrigé, complété ou remplacé silencieusement. La transcription utilisateur bruitée et le texte DOCX restent des sources candidates distinctes ; le scan demeure l'autorité.

## Suite de travail requise

1. Reprendre l'image en haute résolution depuis le PDF source si disponible.
2. Retranscrire chaque ligne arabe à partir des pixels, en conservant les signes réellement visibles.
3. Comparer séparément le texte candidat DOCX et la transcription utilisateur à cette nouvelle transcription.
4. Marquer chaque segment indéchiffrable par un marqueur explicite plutôt que de le deviner.
5. N'ajouter une preuve de validation qu'après une deuxième lecture visuelle indépendante.

## Limite de ce contrôle

L'image Git disponible est de faible définition (448 × 672 px). Le contrôle permet de constater la corruption manifeste de la transcription OCR fournie et les artefacts du DOCX, mais ne permet pas de certifier une transcription complète et exacte. Aucune page n'est déclarée validée à l'issue de ce cycle.


## Recontrôle direct des pixels — cycle 6 (2026-12-05)

L'image JPEG du chemin `assets/idrissiya/005.jpg` a été récupérée depuis la branche et rendue directement pour inspection visuelle pendant ce cycle. Le blob SHA reste `129a4bd960e0e6c3fc5012045aa8b29e76492a84`. La page est un scan portrait de faible définition (448 × 672 px). Le début visible correspond bien au passage narratif que contient l'entrée candidate `pages[page=5]` : « تعالى بل رفعه الله إليه... ». Cette concordance de passage ne prouve toutefois pas l'identité mot à mot de toutes les lignes. Les caractères fins, points diacritiques, hamzas et signes de vocalisation ne sont pas suffisamment nets pour garantir une collation exhaustive. Aucun texte n'a donc été substitué ni certifié. Statut maintenu : `needs_revision` / `discrepancy_found`, preuve de validation nulle.

### Résultat exploitable

- Image source récupérée et visualisée directement : oui.
- Correspondance du passage général avec le candidat DOCX/JSON : oui.
- Comparaison intégrale mot à mot concluante : non.
- Page nouvellement validée : non.
- Blocage précis : scan 448 × 672 px ; il faut le PDF original ou un scan/image de résolution supérieure pour trancher les graphies fines.
