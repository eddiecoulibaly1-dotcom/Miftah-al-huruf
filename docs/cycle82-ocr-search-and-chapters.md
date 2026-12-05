# Cycle 82 — Recherche OCR globale et organisation éditoriale

## Livré
- Recherche globale dans les pages OCR indexées, les OCR locaux et les corrections locales.
- Mode « expression exacte » (séquence contiguë après normalisation de recherche) et mode « tous les mots ».
- Résultats par ligne OCR, avec page source et index de ligne; les lignes sont des candidats de navigation et ne sont pas présentées comme des vers authentifiés.
- Navigation depuis un résultat vers le livre, la page et la ligne candidate.
- Organisation locale par livre > chapitre > qasida/texte > pages sources.
- Ajout manuel des titres de chapitres et qasidas, avec contrôle des numéros de page.
- Sauvegarde de l'organisation dans localStorage et export/import futur à prévoir.
- Module de recherche ajouté au cache obligatoire du Service Worker.

## Limite documentaire importante
Le corpus OCR actuel ne permet pas de déduire de façon fiable les limites de chapitres, les titres de qasidas ni les numéros de vers pour tous les ouvrages. En particulier, plusieurs pages de la Bourdah sont bruitées et certaines pages du Sirr Idrīsiyya contiennent du commentaire. Aucun chapitre ou vers n'est attribué automatiquement. L'utilisateur peut constituer une table des matières vérifiée en saisissant les titres tels qu'ils apparaissent dans les scans et en assignant les pages. La recherche reste limitée au texte OCR réellement disponible.

## Recherche
- Normalisation de recherche seulement (harakat, variantes alif/ya/kaf, formes Unicode); le texte source stocké n'est jamais réécrit.
- Recherche phrase exacte et recherche AND des mots.
- Recherche par ligne avec repli page entière pour une phrase qui traverse un saut de ligne.
- Navigation vers la page et présentation du passage sélectionné.
- RTL/LTR déterminé sur le passage pour l'affichage.

## Validation
Les workflows GitHub Actions Reader Quality et Android Debug sont déclenchés sur la branche `dev/pdf-text-reader`. Les résultats doivent être confirmés avant toute diffusion d'APK.

## Sécurité
Aucun changement sur `main`, aucun merge, aucun déploiement Production, aucun APK Release.
