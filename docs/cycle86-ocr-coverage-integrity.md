# Cycle 86 — intégrité des statistiques de couverture OCR

## Audit
- La branche de travail reste `dev/pdf-text-reader`, séparée de `main`.
- Le manifeste source confirme 87 pages Bourdah, 66 Idrīsiyya, 34 Barhout et un PDF technique distinct.
- L'index OCR contient 187 enregistrements : Bourdah 87 (85 avec texte, 2 image-only), Idrīsiyya 66 (65 avec texte, 1 image-only), Barhout 34 (34 avec texte).
- Les 33 pages textuelles de Barhout proviennent de la couche PDF native et sont étiquetées `tr-Latn` (turc/latin), pas arabe ni français. La couverture est une transcription manuelle limitée à deux éléments latins. Ne pas présenter cette couverture textuelle comme une transcription arabe du contenu.
- Les sources Bourdah et Idrīsiyya déclarent des enregistrements arabes, mais plusieurs pages sont image-only. Le PDF technique est un document séparé et ne doit pas être agrégé au corpus des trois livres.

## Correction
- La couverture du corpus est maintenant calculée sur le nombre de pages déclaré par le manifeste du livre, et non sur le seul nombre d'enregistrements présents dans l'index.
- Les pages sont dédupliquées par numéro et les numéros invalides/hors plage sont ignorés.
- Les pages avec transcription, les pages explicitement image-only et les pages absentes de l'index sont distinguées.
- L'interface affiche séparément les pages absentes de l'index; aucune page manquante n'est présentée comme image-only.
- Les textes sources, les PDF et les transcriptions n'ont pas été modifiés.

## Tests et CI
- Deux tests couvrent les index clairsemés, les doublons, les numéros invalides et la distinction image-only / absent.
- Une première CI sur la version de test initiale a échoué uniquement parce que les objets/arrays issus du contexte `vm` ne partagent pas le même prototype que ceux du test. Le test a été corrigé en comparant les valeurs JSON sérialisées.
- Syntax check et lint ont passé dans cette exécution. Le job a exécuté 225 tests : 223 passés, 2 échecs de comparaison inter-contextes identifiés et corrigés ensuite.
- La validation CI du dernier commit après ce correctif reste à confirmer; aucun succès ne doit être annoncé avant le nouveau résultat GitHub Actions.

## Protection
- Aucun changement sur `main`, aucun merge, aucun déploiement Production et aucune Release APK.
- La correction n'infère pas de texte à partir des scans et ne modifie aucun contenu religieux ou technique.
