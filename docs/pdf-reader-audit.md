# Miftah al-Huruf — audit du lecteur PDF/OCR

**Date : 29 novembre 2026.**

## État Git et préservation
- Branche principale : `main`, commit `93cc96b9ee65f8d6fcd57d9076ce34607fd9365b`.
- Branche de développement active : `dev/pdf-text-reader`, commit audité `733888ad2939e6fcde3fbc8bb24f9e46a1f69351`.
- PR de développement #1 : Draft, ouverte, non fusionnée. Aucun changement sur main/Production.
- Clone local impossible dans l'environnement de cette session (résolution DNS GitHub indisponible); tests locaux non exécutés

## Corpus source
- Bourdah : 87 images, pages 1–87 présentes; OCR préindexé non vide sur 85/87 pages.
- Noms Idrīsiyya : 66 images, pages 1–66 présentes; OCR préindexé non vide sur 31/66 pages.
- Barhout : 34 images, pages 1–34 présentes; OCR préindexé non vide sur 0/34 pages. OCR image à la demande.
- Les PDF source de ces trois ouvrages ne sont pas présents dans le dépôt; les images de page sont conservées. Seul `assets/technique.pdf` (12,896,270 octets) est suivi comme PDF.
- OCR préindexé non validé : il doit rester signalé comme reconnaissance automatique; vérification visuelle obligatoire pour citations, calculs et contenu religieux/technique.

## Architecture actuelle
- PDF.js 4.10.38 : rendu fidèle et extraction de couche texte page par page pour PDF importés.
- Tesseract.js 5.1.1 : OCR local en langues `ara+fra`, sur pages PDF scannées et images des livres.
- IndexedDB : documents PDF, texte OCR, confiance, mots à vérifier, corrections et erreurs de page.
- Service Worker / Cache Storage : préchargement explicite des ressources OCR et PDF; readiness report conservateur.
- CI GitHub Actions : `npm run check`, `npm test`, puis build Android debug `assembleDebug` et artifact.

## Dernière validation CI connue avant cette amélioration
- Commit `f212c97cddf09750e4e32401b815fe478aa4ccce` : Quality PASS et Android Debug PASS.
- Run : https://github.com/eddiecoulibaly1-dotcom/Miftah-al-huruf/actions/runs/46306999711
- Artifact APK debug : 28,413,741 octets; digest SHA-256 `b8e14764d90ed06e30540f8afc0fc5715dac54525249eed2ffbf40ce4b933a5e`; expiration 27 février 2027.
- Preview Vercel non détectée lors de l'audit; aucun test d'installation sur appareil Android ni test réel en mode avion n'est attesté.

## Risques / prochaines priorités
1. Tester réellement la préparation OCR hors connexion après téléchargement (PWA et APK) : les dépendances restent servies depuis des CDN et la readiness de cache ne remplace pas le test en mode avion.
2. Améliorer la correction et l'affichage des tokens OCR incertains (fait dans ce cycle : surlignage inline et correction IndexedDB).
3. Obtenir les PDF originaux des trois ouvrages si disponibles/licenciés, pour les intégrer comme source de rendu PDF fidèle, sans supprimer les images actuelles.
4. Évaluer un moteur OCR natif Android seulement après mesures de performance, mémoire et qualité; garder le pipeline web/PWA pour les appareils et environnements compatibles.
