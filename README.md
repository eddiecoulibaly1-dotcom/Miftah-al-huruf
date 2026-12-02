# Miftah al-Huruf

Prototype mobile-first/offline reader for La Bourdah, Sirr Idrissiya, Barhout/Celcelutiye, plus the technical source.

## What is included
- Offline page-image reader for the three main scanned books.
- Exact Abjad Maghrébin table supplied by the user.
- Exact four-element classification and pivot 2049.
- Three-way arithmetic verification.
- Structured six-part analysis screen.
- Local assistant shell.
- PWA manifest/service worker.

## Android/APK
This package is web/PWA source prepared for Capacitor. Development-branch pushes run Quality/OCR checks; pull-request validation runs Quality/OCR plus an **Android Debug APK artifact** (archive plus SHA-256). A manual workflow dispatch can also request targeted OCR and a Debug build. This is a test build only; no release signing, publication, or production deployment is performed.

Correction d’inventaire (audit de la branche `main`) : seul `assets/technique.pdf` est présent comme PDF. Les trois corpus principaux sont embarqués sous forme d’images de pages; leur index OCR contient 85/87 pages de La Bourdah, 31/66 pages des Noms Idrīsiyya et 0/34 pages de Barhout. Les 71 pages sans texte OCR sont signalées comme nécessitant une transcription/OCR.


## Lecteur texte et PDF importés (branche de développement)

- Les livres embarqués conservent leur image originale et offrent un mode texte OCR / transcription locale par page. Les pages sans index OCR peuvent être reconnues à la demande depuis l’image embarquée (Tesseract arabe/français).
- Les corrections sont stockées sur l'appareil et exportables; elles ne remplacent pas le texte OCR source.
- L'import d'un PDF local extrait le texte natif page par page. Les pages scannées sont marquées et peuvent être OCRisées à la demande en arabe et français (Tesseract.js; première utilisation nécessite le téléchargement du moteur et des modèles).
- Le PDF importé et ses textes sont enregistrés dans IndexedDB pour une réouverture locale. L'OCR hors ligne dépend du cache du moteur et des modèles déjà téléchargés.
- OCR des pages images du corpus : résultats et corrections sauvegardés localement dans IndexedDB, réutilisés pour la recherche et exportables dans le backup JSON. Le moteur/modèles OCR doivent avoir été téléchargés une première fois pour fonctionner hors ligne.
- Tests : `npm test`; syntaxe : `npm run check`. Un workflow de qualité et APK Android debug est ajouté sur la branche `dev/pdf-text-reader`.


### Audit OCR (main, 29 novembre 2026)

- La Bourdah : 85 pages OCR non vides sur 87; 13 pages textuelles signalées faibles par l’heuristique.
- Noms Idrīsiyya : 31/66 pages OCR non vides; 2 pages textuelles signalées faibles.
- Barhout : 0/34 pages OCR textuelles; images uniquement.
- Total : 116 pages avec texte OCR, 71 sans texte. Les alertes de qualité sont heuristiques, pas une validation linguistique.


### Robustesse de l’import PDF (29 novembre 2026)

- Les pages avec couche texte très courte sont classées comme candidates OCR sans supprimer la couche native; l’utilisateur peut vérifier l’original.
- Une erreur d’extraction sur une page ne bloque plus l’import des autres pages. L’erreur est conservée par page et le texte peut être récupéré par OCR.
- Une tentative OCR en échec est mémorisée sans écraser le texte déjà extrait/reconnu; le traitement de toutes les pages continue et affiche les pages en échec.
- Le Service Worker version 1.1.3 ne renvoie la page d’accueil que pour les navigations en mode hors connexion; les requêtes de ressources en échec ne reçoivent plus un HTML fallback inadapté.


### Correctif de fiabilité PDF (cycle 29 novembre 2026)

- Les octets du PDF sont désormais clonés avant d'être passés à PDF.js : le worker PDF.js peut transférer/détacher son tableau, ce qui risquait de rendre les octets stockés inutilisables pour la réouverture et le rendu ultérieur. L'original reste conservé pour IndexedDB.
- Le résultat de la préparation OCR hors connexion ne renvoie plus `ready: true` quand les ressources sont initialisées mais que le cache offline reste incomplet. `initialized` indique l'initialisation runtime, `ready`/`offlineReady` ne sont vrais que si toutes les ressources attendues sont confirmées.
- Test de régression ajouté pour la copie des octets PDF et l'absence d'altération de la source.


### Développement OCR — état au 30 novembre 2026

- Idrīsiyya : **52/66 pages (78,8%)** ont maintenant un texte indexé sur la branche de développement; pages 47–56 ajoutées comme candidates OCR non vérifiées.
- Pages 47–51: Tesseract arabe 5.5.0 à 180 DPI, prétraitements/crops documentés, confiance et mots incertains conservés. La page 50 utilise le seuil adaptatif Gaussian 35/11, PSM 6, crop supérieur 6%; confiance 87,8%, 173 mots, 8 sous 55% et 7 sous 40%. Les scans restent la source fidèle; aucun OCR n'est corrigé automatiquement.
- La page 41 et les pages 57–66 restent à traiter. La couverture et la qualité OCR sont distinctes de la validation linguistique humaine.


### Cycle 25 — Idrīsiyya page 51 (30 novembre 2026)

- OCR brut évalué depuis le PDF original (page 51) à 180 DPI avec Tesseract 5.5.0 Arabic, PSM 6, seuil Otsu et recadrage supérieur 6,5% pour exclure l'en-tête.
- Candidate : confiance moyenne **86,7%**, médiane 92%, 246 mots, 15 sous 55%, 7 sous 40%, 1 295 caractères. Les tokens incertains sont conservés pour surlignage.
- La transcription est **non vérifiée**. Aucun texte n'a été corrigé ou complété; comparer à l'image assets/idrissiya/051.jpg. La couverture passe à **50/66 (75,8%)**.


### Cycle 26 — Idrīsiyya page 52 (30 novembre 2026)

- Candidate OCR intégrée depuis l’image du dépôt `assets/idrissiya/052.jpg` (439×671 px), pas depuis le PDF source original, qui n’a pas pu être récupéré dans ce cycle.
- Tesseract 5.3.4 Arabic : crop supérieur 6,5%, agrandissement Lanczos 2×, seuil adaptatif Gaussian 71/22, PSM 4 (meilleure candidate CI). Confiance moyenne **82,9%**, médiane 91%, 242 mots, 25 sous 55%, 13 sous 40%.
- Candidate **non vérifiée**, avec surlignage des incertitudes; aucune correction/paraphrase. Le scan image demeure la référence et le texte peut être incomplet. Les SHA-256 du texte OCR brut et de l’image source sont conservés et testés. Couverture : **51/66 (77,3%)**.
- Le pipeline de comparaison CI inclut maintenant variantes prétraitées et image source en artifact; il n’intègre jamais automatiquement un résultat OCR.


### Cycle 27 — Idrīsiyya page 53 (30 novembre 2026)

- La page 053 du dépôt est un scan paysage 692×519 orienté de côté. Le pipeline OCR détecte les images paysage, applique une rotation 90° antihoraire pour la reconnaissance, conserve la taille/hash source et marque la rotation dans chaque candidate. Les variantes paysage évaluent aussi PSM 3.
- Candidate intégrée : Adaptive Gaussian 71/22 + Lanczos 2×, crop haut 6,5%, PSM 3, Tesseract 5.3.4 Arabic. Confiance moyenne **71,5%**, médiane 84%, 259 mots; **57 mots sous 55% et 37 sous 40%**. Candidate non vérifiée et de faible qualité; OCR incomplet, fin de page tronquée, erreurs possibles. Le scan reste prioritaire.
- Aucun mot n'a été corrigé, paraphrasé ou complété. Le texte brut et ses tokens incertains sont conservés; SHA-256 du texte OCR et de l'image source sont testés. Couverture : **53/66 (80,3%)**.
- Le pipeline CI compare candidates et upload les sources OCR en artifact. L'intégration ne remplace pas la vérification humaine.


### Cycle 28 — Idrīsiyya page 54 (30 novembre 2026)

- Candidate OCR brute intégrée à partir de `assets/idrissiya/054.jpg` (465×678 px; SHA-256 image conservé). Le PDF original n'a pas été disponible ce cycle.
- Tesseract 5.5.0 Arabic, seuil adaptatif Gaussian 71/22, Lanczos 2×, crop supérieur 5%, PSM 6. Candidate: **81,4% moyenne**, médiane 90%, 244 mots, 30 sous 55%, 15 sous 40%, 1 280 caractères.
- Texte brut **non vérifié**. Aucun mot n'est corrigé ou complété. Les 30 tokens incertains sont conservés; comparez au scan et au PDF original avant citation. Le hash SHA-256 du texte est testé.
- Le pipeline CI génère désormais les candidates page 54 et l'image source. Le helper OCR accepte un ratio de crop configurable pour le candidat agrandi.
- Couverture Idrīsiyya : **55/66 (83,3%)**; 11 pages restent sans texte (page 41 et 57–66). Total corpus: 173/187 pages indexées (92,5%); 14 pages sans texte.
- Le build Android CI vérifie désormais l'archive APK et publie son SHA-256 avec l'artifact; la stratégie de retry Maven Central est étendue à quatre tentatives avec backoff exponentiel en cas de 429/erreur transitoire. Un premier test Python a détecté que les labels de crop restaient hardcodés à 6,5%; ils sont maintenant calculés à partir du ratio configuré (test 5% ajouté).


### Cycle 29 — Idrīsiyya page 55 (30 novembre 2026)

- Candidate OCR brute depuis `assets/idrissiya/055.jpg` (459×679 px; hash image conservé). PDF original non disponible; scan faible contraste.
- Tesseract 5.5.0 Arabic, Adaptive Gaussian 71/22, Lanczos 2×, crop supérieur 5%, PSM 6. Candidate: **80,3% moyenne**, médiane 91%, 244 mots, 33 sous 55%, 15 sous 40%, 1 264 caractères.
- Candidate **non vérifiée**, sans correction/paraphrase. 33 tokens incertains conservés. Fin de page possiblement tronquée; comparez au scan/PDF original avant citation.
- CI génère maintenant les candidates page 55 avec le crop configurable 5% et upload l'image source. Le premier test PR a échoué uniquement sur une assertion de fin de texte qui ignorait le saut de ligne OCR; l'assertion a été ajustée pour conserver les retours ligne source; la comparaison de l'avertissement de fin de page est insensible à la casse. Tesseract CI est 5.3.4; pour page 55, la candidate CI reproduit exactement le texte indexé et les métriques (80,3/91/244/33/15). Pour page 54, les scores/textes CI 5.3.4 diffèrent de la candidate locale 5.5.0.
- Couverture Idrīsiyya : **54/66 (81,8%)**; 12 pages restent sans texte (page 41 et 56–66). Total corpus: 172/187 pages indexées (92,0%); 15 pages sans texte.


### Cycle 30 — Idrīsiyya page 56 (30 novembre 2026)

- Candidate OCR brute depuis `assets/idrissiya/056.jpg` (448×677 px; hash image conservé). PDF original non disponible; scan faible contraste.
- Tesseract 5.5.0 Arabic, adaptive Gaussian 71/22, Lanczos 2×, crop 5%, PSM 6. Candidate: **83,3% moyenne**, médiane 91%, 252 mots, 22 sous 55%, 12 sous 40%, 1 343 caractères.
- Texte **non vérifié**, aucune correction/paraphrase; 22 tokens incertains gardés et 12 particulièrement faibles. Source scan prioritaire.
- CI génère candidates page 56 avec le crop configurable et upload l'image source. Le PDF original doit être retrouvé pour validation. Un test a été corrigé après avoir attendu un titre imprimé page 57 qui ne figure pas dans la transcription page 56; l'assertion cible maintenant la phrase de fin réellement indexée.
- Couverture Idrīsiyya : **55/66 (83,3%)**; 11 pages restent sans texte (page 41 et 57–66). Total corpus: 173/187 pages indexées (92,5%); 14 pages sans texte.


### Cycle 31 — Idrīsiyya page 57 (30 novembre 2026)

- OCR brut évalué par CI Tesseract 5.3.4 sur 24 variantes de prétraitement. Candidate retenue: seuil adaptatif Gaussian 71/22, Lanczos 2×, crop supérieur 5%, PSM 6; moyenne **73,1%**, médiane 83%, 223 mots, 51 sous 55%, 28 sous 40%, 1 141 caractères.
- Texte **faible qualité, non vérifié et tronqué en fin de page**. Le texte OCR brut n’a pas été corrigé, complété ni paraphrasé; les 51 tokens incertains sont conservés. Scan source prioritaire; PDF original non disponible.
- Image source assets/idrissiya/057.jpg (453×673); hashes SHA-256 de l’image et du texte brut conservés et testés. L’intégration est une transcription candidate d’accessibilité, pas une version fiable à citer.
- Couverture Idrīsiyya : **56/66 (84,8%)**; 10 pages restent sans texte (page 41 et 58–66). Total corpus: **174/187 pages (93,0%)**, 13 pages sans texte.
- Le workflow CI génère et publie l’artifact OCR candidates page 57. Les déclenchements push et pull_request en double sont réduits: validation PR vers main et déclenchement manuel uniquement.


### Cycle 32 — Idrīsiyya page 58, OCR depuis PDF source (30 novembre 2026)

- Le PDF original Idrīsiyya a été retrouvé dans la Library; l’OCR page 58 utilise le PDF original, page PDF 58 (page imprimée 57), rendu 300 DPI (1986×2979), Tesseract 5.5.0 Arabic, crop haut 5%, seuil adaptatif Gaussian 71/22, PSM 4.
- Candidate brute: moyenne **83,2%**, médiane 91%, 203 tokens; 20 sous 55%, 13 sous 40%. Texte non vérifié; aucune correction/paraphrase. La page commence et se termine en continuation, ne pas compléter les phrases.
- SHA-256 PDF source, rendu et texte OCR enregistrés et testés. La vue fidèle de l’app reste l’image du dépôt; l’OCR source est extrait du PDF Library haute résolution.
- CI génère également des candidates OCR à partir de l’image du dépôt 058.jpg pour comparer le scan embarqué au candidat haute résolution; artifact dédié.
- Audit recalculé directement sur `data/ocr-index.json`: Idrīsiyya **57/66 pages (86,4%)**; corpus **175/187 pages (93,6%)**, 12 pages sans texte (Bourdah 2, Idrīsiyya 9 dont page 41 et 59–66, Barhout 1). Les compteurs historiques des cycles 28–31 dans ce README ne sont pas parfaitement monotones; ce relevé de l’index actuel est la référence.

### Cycle 32 — Source audit / CI OCR comparison (addendum)

- Source PDFs audited with PyMuPDF: Bourdah 87 pages, no text layer, 87 image-only pages; Idrīsiyya 66 pages, no text layer, 66 image-only pages; Barhout 34 pages, page 1 image-only and pages 2–34 with native text. Text extraction count for Barhout: 10,611 raw characters, 10,577 after trimming each page. Earlier notes report 10,758; this audit records its extraction method and measured value.
- SHA-256 source PDFs: Bourdah `dcefb612e6f843a6cb624873a53ed9cb6e4ddac7224d9efc90bf3598d4e91789`; Idrīsiyya `7555ad157c266227dcad778df7dbc9bd5c9c0e6003dcbe8bc959cdccc2aa4def`; Barhout `ceb9e6ccca7ec8024aa9e5943abc7b14ba0910c4f79005aa0a0addf10465538b`.
- Page 58 repository-scan comparison: 447×671 image, hash `a784fbc1cd3d3263bb5731239c2c54df3f51a3debdc155446415c78062b21ab4`; best CI candidate adaptive 71/22, 2×, crop 5%, PSM 4, mean 80.9%, median 90%, 205 words, 22 under 55%, 14 under 40%. High-resolution source-PDF candidate remains slightly higher-confidence and is the one integrated.
- CI Run 310 completed: quality 69/69, Android Debug PASS, OCR candidate pipeline 52–58 PASS. Artifact page 58 candidate digest `sha256:1fd6c0630b329a8a27084196c7cf49e0c9ecaaed3613c17e58dc69b5852996ae`.


### Cycle 33 — Idrīsiyya page 59 (30 novembre 2026)

- OCR brut retenu depuis le PDF original de la Library, page PDF 59 (page imprimée 58), rendu 300 DPI (1995×2976), Tesseract 5.5.0 Arabic, crop haut 5%, Adaptive Gaussian 71/22, PSM 6.
- Candidate : moyenne **81,4%**, médiane 91%, 257 mots; 30 sous 55%, 22 sous 40%, 1 323 caractères. Comparaison locale additionnelle : adaptive 51/17, PSM 6 (80,9%, 251 mots, 17 sous 40%) et Otsu PSM 4 (78,9%, 250 mots). Candidate intégrée choisie pour son score moyen et sa couverture de tokens; aucun texte OCR n'est corrigé.
- Texte **non vérifié**, début en continuation, formule initiale très incertaine et fin tronquée (« حتى إن »). Le texte source est conservé avec hashes PDF, rendu et OCR; la vue fidèle reste assets/idrissiya/059.jpg. Le Git blob SHA et les dimensions de l'image embarquée sont testés.
- Le workflow CI ajoute les candidates page 59 depuis l'image du dépôt pour une comparaison reproductible; le PDF Library n'est pas inclus dans le repo.
- Couverture actuelle : Idrīsiyya **58/66 (87,9%)**; pages 41 et 60–66 à traiter. Corpus **176/187 (94,1%)**, 11 pages sans texte (Bourdah 2, Idrīsiyya 8, Barhout 1).


### Cycle 34 — Idrīsiyya page 60 (30 novembre 2026)

- OCR brut depuis le PDF original de la Library, page PDF 60 (page imprimée 59), rendu 300 DPI (1982×3041), Tesseract 5.5.0 Arabic, seuil adaptatif Gaussian 71/22, PSM 6, crop haut 0% (l’image entière conserve l’en-tête et le début de ligne).
- Candidate : moyenne **79,7%**, médiane 90%, 231 mots; 33 sous 55%, 22 sous 40%, 1 224 caractères. Comparaison locale : crop 5% (80,0%, 227 mots, 21 sous 40%) et crop 4% (79,6%, 229 mots, 23 sous 40%). Candidate intégrée privilégie la couverture des tokens; le texte brut reste inchangé.
- Transcription **non vérifiée**, début en continuation, en-tête très incertain et fin tronquée (« فإذا مانت »). Hashes PDF, rendu et OCR; Git blob SHA et dimensions de l’image du dépôt conservés et testés. La vue fidèle reste assets/idrissiya/060.jpg.
- CI ajoute la génération et l’artifact des candidates page 60 depuis le scan du dépôt; le PDF source de la Library n’est pas embarqué.
- Couverture actuelle : Idrīsiyya **59/66 (89,4%)**; pages 41 et 61–66 à traiter. Corpus **177/187 (94,7%)**, 10 pages sans texte (Bourdah 2, Idrīsiyya 7, Barhout 1).


### Cycle 35 — Idrīsiyya page 61 (30 novembre 2026)

- OCR brut depuis le PDF original de la Library, page PDF 61 (page imprimée 60), rendu 300 DPI (2041×3125), Tesseract 5.5.0 Arabic, Adaptive Gaussian 51/17, PSM 6, sans crop haut pour préserver le début du texte.
- Candidate : moyenne **77,4%**, médiane 90%, 208 mots; 38 sous 55%, 19 sous 40%, 1 052 caractères. Comparaison : adaptive 71/22 crop 5% PSM 6 (80,8%, 177 mots, 13 sous 40%) et crop 0% (78,6%, 171 mots). Candidate intégrée choisie pour une meilleure couverture, malgré la confiance moyenne plus basse.
- Texte **non vérifié**, début en continuation, en-tête OCR faible et titre de section non reconnu dans la candidate; ne pas le compléter. Hashes PDF, rendu et OCR conservés, image source de l’app non modifiée.
- CI génère et upload les candidates page 61 depuis le scan du dépôt pour comparaison reproductible.
- Couverture actuelle : Idrīsiyya **60/66 (90,9%)**; pages 41 et 62–66 restent sans texte. Corpus **178/187 (95,2%)**, 9 pages sans texte (Bourdah 2, Idrīsiyya 6, Barhout 1).


### Cycle 36 — audit du head courant et OCR page 62 (30 novembre 2026)

- Recalcul depuis `data/ocr-index.json` : Bourdah **85/87**, Idrīsiyya **60/66**, Barhout **33/34**; total **178/187 pages (95,2%)** avec texte indexé. Pages sans texte : Bourdah 78, 87; Idrīsiyya 41, 62–66; Barhout 1. Cette indexation n’est pas une validation linguistique.
- La CI Reader ajoute la génération et l’upload d’un artifact de candidates OCR de la page 62 (`assets/idrissiya/062.jpg`), crop configurable 2% pour les candidates agrandies. Le step d’upload page 61 est également ajouté afin de conserver les résultats et la source de cette page.
- Dans ce cycle, le PDF source haute résolution n’a pas pu être rematérialisé depuis la Library; page 62 est évaluée uniquement à partir du scan du dépôt. N’intégrer aucun texte avant comparaison des candidates et validation des incertitudes; ne corriger ni compléter le texte OCR.
- Commit workflow : `a80aff910442b66ba1eb7bfc73196df2803c4e60`. Quality/Android/OCR du head actuel restent à revalider; le Run 312 précédent concerne le commit Cycle 32 et n’est pas une validation du head Cycle 36.

- Réduction du temps CI OCR : au lieu de recalculer les candidates des pages historiques 52–61 à chaque validation, le job OCR traite désormais une page cible unique. Le déclenchement manuel accepte un numéro 1–66 (par défaut 62), valide la présence du scan et upload le JSON + image après génération. Un test Python de workflow vérifie l’ordre génération/upload et les chemins d’artifact.

- Correctif CI : l’échec initial du ciblage page 62 provenait des noms d’images à trois chiffres (`062.jpg`), tandis que l’entrée de workflow est numérique (`62`). Le job formate maintenant le chemin source en `%03d` tout en conservant le numéro de page normal dans le JSON. Test de régression ajouté. La première validation Quality a passé; OCR avait échoué sur ce chemin avant correction. Nouvelle CI du commit de correction en attente.

- Page 62 intégrée depuis la candidate CI retenue (scan dépôt uniquement): Adaptive Gaussian 71/22, crop 2%, Lanczos 2×, PSM 4, Tesseract 5.3.4; **75,4%** moyenne, médiane 88, 187 tokens, 36 sous 55%, 23 sous 40%, 1 004 caractères. Texte brut non vérifié, début en continuation et en-tête faible; aucune correction/paraphrase. Hashes source image + OCR, blob Git, dimensions et compteurs testés. Couverture Idrīsiyya **61/66**, corpus **179/187 (95,7%)**; pages sans texte: Bourdah 78,87; Idrīsiyya 41,63–66; Barhout 1.


### Cycle 37 — Idrīsiyya page 63 (30 novembre 2026)

- OCR candidates CI du scan assets/idrissiya/063.jpg (454×666; SHA-256 9320e4efd156306ce32a7ab4e86e099596163f20e0047bade7e99bc226d220ad), Tesseract 5.3.4 Arabic, 24 variantes (12 prétraitements × PSM 4/6).
- Candidate intégrée pour la **complétude du contenu**, pas pour le score seul: Adaptive Gaussian 51/17, crop supérieur 6,5%, PSM 6. Elle conserve l’en-tête de l’« الاسم الأربعون », les deux vers OCR et la section 41, alors que les candidates plus confiantes omettent une partie du début. Moyenne **72,6%**, médiane 85%, 205 tokens; 52 sous 55%, 24 sous 40%, 1 077 caractères.
- Candidate **faible qualité, non vérifiée**. L’en-tête et le numéro de page sont bruités; erreurs et passages incomplets possibles. Aucun texte n’a été corrigé, paraphrasé ou complété. Comparez chaque passage au scan original; ne pas citer sans vérification.
- Alternatives enregistrées: Adaptive 71/22 + upscale 2×, crop 2%, PSM 4 (80,6%, médiane 91, 197 tokens, 23 sous 55%, 11 sous 40%) et PSM 6 (79,5%, 199 tokens, 30 sous 55%, 19 sous 40%). Elles sont plus confiantes mais moins complètes au début.
- PDF original haute résolution indisponible; source scan dépôt uniquement. Hash OCR brut 3d72361df202b9692dc4dfc9fe72c2e6f1d8cc8d8d63f4297921da9a5fa42d8e; Git blob de l’image 3facc8ce40fb923620a97a3a72d03d8774ee3228. Tests de provenance, hash, compteurs et tokens incertains ajoutés.
- Couverture recalculée : Idrīsiyya **62/66 (93,9%)**; pages 41 et 64–66 restent sans texte. Corpus **180/187 (96,3%)**, 7 pages sans texte (Bourdah 78/87; Idrīsiyya 41,64–66; Barhout 1).
- Le workflow Reader CI cible maintenant la page 63 par défaut; le job OCR reste paramétrable 1–66. Quality PASS avant intégration; CI finale du commit d’intégration en cours.


### Cycle 38 — Idrīsiyya page 64, OCR haute résolution PDF (30 novembre 2026)

- Audit des trois PDF source rematerialisés: Bourdah 87 pages, 0 couche texte (87 scans); Idrīsiyya 66 pages, 0 couche texte (66 scans); Barhout 34 pages, page 1 image-only et pages 2–34 avec couche texte native. Hashes PDF vérifiés à nouveau; ils correspondent à l’audit Cycle 32.
- Idrīsiyya p.64 (page imprimée 63): OCR local du PDF source Library, rendu 180 DPI (1247×1847), Tesseract 5.5.0 Arabic, crop haut 5%, autocontrast + Adaptive Gaussian 51/17, PSM 6. Candidate brute: moyenne **86,6%**, médiane 92%, 207 tokens; 12 sous 55%, 5 sous 40%, 1 059 caractères. Non vérifiée; fin/date possiblement en continuation/tronquée. Le titre visible « خاتمة » n’est pas reconnu et reste omis (signalé, jamais ajouté au texte). Aucune correction, paraphrase ou complétion.
- Comparaison CI indépendante depuis le scan dépôt 449×665, Tesseract 5.3.4: meilleure candidate 81,9%, médiane 91%, 215 tokens, 20 sous 55%, 12 sous 40%. Le PDF haute résolution donne un score moyen supérieur et moins de tokens incertains; l’image fidèle dans l’app demeure assets/idrissiya/064.jpg.
- Hashes source PDF, rendu 180 DPI, image dépôt et texte OCR enregistrés/testés. Alternatives OCR 180 DPI et scan CI conservées en métadonnées. Le premier run Quality a révélé deux assertions obsolètes (page 63 supposait p.64 vide et les hashes source/rendu étaient recherchés dans le champ source au lieu des flags); elles ont été corrigées avant la validation finale.
- Coverage recalculée: Bourdah 85/87; Idrīsiyya 63/66; Barhout 33/34; **181/187 (96,8%)**. 6 pages sans transcription: Bourdah 78/87; Idrīsiyya 41,65,66; Barhout 1.
- Le workflow reader-ci cible désormais page 64 par défaut; un PR temporaire #8 a été ouvert pour validation OCR CI et APK, puis fermé sans merge. PR #1 reste Draft; main/Production non touchées.



### Cycle 39 — Idrīsiyya page 65, colophon OCR et orientation

- Audit du head précédent `9abfd02`: PR #1 Draft toujours ouverte, Run 356 complet PASS; main `93cc96b9ee65f8d6fcd57d9076ce34607fd9365b` inchangée.
- Page 65 (page imprimée 54, colophon): candidate brute issue du rendu PDF haute résolution conservé dans le preflight Cycle 38 (180 DPI, 1283×1058; PDF SHA-256 `7555ad157c266227dcad778df7dbc9bd5c9c0e6003dcbe8bc959cdccc2aa4def`, rendu SHA-256 `78b9bd0684774e4a9ef0f4e8367b7bafc05506e49364a966d2dea67fdd292fb3`). Le PDF source n’a pas été rematérialisé dans ce cycle; le rendu preflight reste disponible.
- OCR Tesseract 5.5.0 Arabic: Adaptive Gaussian 51/17, crop 0%, PSM 4. Candidate 83,1% moyenne, médiane 92%, 96 mots, 8 sous 55%, 6 sous 40%, 526 caractères. PSM 11 obtient 85,4% mais omet la première ligne et ne donne que 83 mots; PSM 4 choisi pour la couverture. Les chiffres/dates de colophon sont suspects, laissés bruts, aucune correction automatique.
- Scan embarqué `assets/idrissiya/065.jpg`: 462×381, 16 078 octets, Git blob `513fde52ae1343f4ca313d3a6e302793051e9bd5`. Image paysage mais texte déjà horizontal: OCR CI force 0° pour page 65. Le pipeline Python et le workflow ajoutent un override rotation (auto/0/90/180/270) et un test de régression; les autres pages gardent l’orientation auto.
- Hash OCR `b070d02e0e1a64292e717066f83ee9aa8aab1d3c3b95c484a131be70dcba874b`; candidate non vérifiée, comparez au scan avant citation.
- Couverture recalculée: Bourdah 85/87, Idrīsiyya 64/66, Barhout 33/34; total **182/187 (97,3%)**. Pages sans texte: Bourdah 78/87; Idrīsiyya 41 et 66; Barhout 1. Page 66 reste couverture/image-only.
- CI Run 364 (head `155b1fe`) a validé Quality (82/82 tests JS, 8/8 tests Python), OCR page 65 (rotation 0°), Android Debug, archive APK et upload. Candidate scan CI: 76,3%, médiane 88,5, 98 mots, 18 sous 55%, 13 sous 40%, hash `65c948434420ce435963a35299aae5edcff40316aac33d8cece08a4e919d8550`; conservée comme alternative, inférieure au rendu PDF 83,1%. APK Debug 29 535 792 octets, SHA-256 `aeb45f2fe8da9521da1c75e260a6d0234260055124daefced3706aaff05b8f4a`. Corrections des échecs intermédiaires (CLI syntax, hash/texte OCR, assertions, chemin OCR dynamique) sont intégrées. Le commit README-only est à revalider.


### Cycle 40 — Idrīsiyya page 41, OCR préflight

- Scan fidèle `assets/idrissiya/041.jpg`: 444×652, 25 400 octets, Git blob `c4a08ab6062f1a66f4d9ee1ced7a6b393596bed5`. Il s’agit d’une page de texte courant (page imprimée 40), pas d’une couverture; la couche OCR manque actuellement.
- PDF haute résolution non disponible; OCR depuis scan dépôt uniquement. Candidate retenue pour couverture: Adaptive Gaussian 71/22, upscale 2×, crop 2%, PSM4, Tesseract 5.3.4 Arabic: moyenne 72,3%, médiane 85%, 263 mots, 1 331 caractères; 59 sous 55%, 32 sous 40%. PSM6 alternative 71,9%, 260 mots, moins complète.
- Transcription brute intégrée avec avertissements: page imprimée 40 reconnue «00», en-tête/titre très bruités, fin tronquée («حتى أنه لو تنفس على»), continuation page42. Aucune correction/paraphrase/complétion. Comparez au scan et corrigez manuellement avant citation.
- Hash image `d859020d02f4ea03dbe09b65ab9149e89f73d9e78ef8b5c86ea5cd6365d2624a`, Git blob `c4a08ab6062f1a66f4d9ee1ced7a6b393596bed5`; hash OCR `eced03337c92cc98398b96e6ac26890ab1158d73f3e3c92e6c664e53f28e5d9e`. Run 366 a validé préflight OCR CI page41 et Quality; Run367 (commit d’intégration) à confirmer. Couverture: Bourdah 85/87, Idrīsiyya 65/66, Barhout33/34, total **183/187 (97,9%)**; pages sans texte: Bourdah78,87; Idrīsiyya66 (cover); Barhout1. Page66 reste image-only.


### Color-aware OCR candidate review (development)

The development OCR candidate workflow can optionally generate supplementary color-channel (red/green/blue Otsu) and hue/saturation-mask candidates for colored scans. It records crop ratios and source/text hashes; these variants are never merged automatically and must be reviewed against the unchanged page image. The PR validation applies the color-aware mode to Bourdah page 78 with a conservative left-margin crop to reduce ornamental border noise. Low-confidence religious text remains image-only.


### Cycle 45 — Mobile PDF import preflight and quota recovery

- Import guard runs before reading the PDF into memory: hard cap **32 MiB**; PDFs above the limit are rejected with guidance to compress/split.
- If the browser exposes storage quota, preflight requires the estimated free space to cover the file plus an **8 MiB safety reserve**. Unknown quota is not a blocker, but the size cap still applies.
- IndexedDB quota failures now return an actionable recovery message; the failed import does not replace existing stored documents.
- Import UI explains the limits and displays the actual failure reason rather than a generic PDF.js message.
- Added regression tests for size boundaries, quota reserve, preflight-before-buffering, and UI/error messaging.
- These guards are conservative mobile protections, not a guarantee against device-specific memory pressure. Physical Android/offline testing remains required.

- The local PDF library now exposes a per-document delete action. It validates that the record is an imported PDF (binary + page metadata) and refuses corpus OCR records; this allows freeing local space without wiping the corpus OCR store.


### Cycle 46 — reprise sûre de l’extraction PDF interrompue

- L’import crée maintenant un record durable avec des pages en attente avant de démarrer l’extraction.
- Chaque page extrait sa couche texte puis sauvegarde son résultat, son statut et la progression avant de signaler l’avancement. Une fermeture/crash pendant l’import laisse les pages restantes identifiables.
- Les bytes PDF sont stockés dans un record IndexedDB séparé, lié au document; les checkpoints de pages n’écrivent plus le gros fichier à chaque sauvegarde. Les anciens records avec bytes inline restent lisibles et migrent au prochain write.
- La bibliothèque affiche le statut/progrès et une action **Reprendre / retenter** pour les imports incomplets ou les pages d’extraction en erreur. Le lecteur propose aussi de reprendre.
- La reprise réessaie seulement les pages en attente ou en échec d’extraction; elle conserve les pages OCR, les corrections manuelles et la couche native déjà traitées.
- Les erreurs OCR sont distinctes des erreurs d’extraction texte; elles ne sont pas relancées par le mécanisme de reprise de l’extraction.
- Suppression d’un PDF importé efface aussi le record binaire séparé, sans toucher aux records du corpus OCR.
- Le fichier binaire est retiré de l’objet en mémoire après persistance; les checkpoints et reprises ne gardent que les métadonnées/pages. Une correction manuelle empêche la reprise de remplacer cette page; « Restaurer source » réactive la page en erreur pour un nouvel essai.
- Une transcription manuelle sur une page en erreur résout l’état d’extraction; la provenance de l’erreur est conservée séparément. « Restaurer source » réinstalle l’erreur et permet un nouvel essai OCR/extraction.
- Tests de régression statiques ajoutés pour checkpoints, stockage binaire séparé, reprise, erreurs, corrections protégées, résolution manuelle et actions UI. CI du head final à suivre.
- Aucune modification de main, Production, merge ou Release.


# Cycle 50 — OCR coverage labels and text access for all corpus pages

## Audit (1 December 2026)
- Rechecked branch head `cd6bcdcd`, PR #1 draft, main SHA `93cc96b9`, and CI runs 46627610707 (Reader Quality/OCR PASS) and 46627605566 (Android Debug PASS).
- Re-materialized all three source PDFs and inspected unresolved image-only pages: Bourdah p.78 is colorful calligraphy with noisy OCR across 400-DPI/color-channel variants; p.87 is decorative with no meaningful text. Idrīsiyya p.66 is a blurred rear cover; 24 OCR variants and targeted crops produced only 4 low-confidence words (best average 43.5%), so no speculative transcription was added.
- Barhout p.1 is a cover. Existing index retains only the visually transcribed Latin title/site, marked manual and unconfirmed; the Arabic logo is deliberately omitted. OCR variants were too noisy to replace that transcription.
- Current index counts: Bourdah 85/87 pages with text; Idrīsiyya 65/66; Barhout 34/34 (33 native PDF text-layer pages plus 1 manual cover transcription). Total 184/187 = 98.4% with text. Remaining image-only pages are Bourdah 78, 87 and Idrīsiyya 66. This is availability, not linguistic verification.

## Implementation
- Removed stale static OCR status/count fields from book metadata.
- Home and Corpus cards now compute page-text availability from the loaded OCR index and disclose image-only pages, native PDF text-layer pages and manual cover transcription separately.
- Reader image mode now displays indexed text whenever available, including Barhout native text and its manual cover. The previous `b.ocr === 'aucun'` gate suppressed Barhout text.
- Manual cover transcription now gets its own source label/note and no longer receives an inaccurate “OCR confidence unavailable” warning. OCR sources still require source comparison when confidence is absent.
- Added regression tests for corpus coverage counts, catalog labels, image-mode text visibility and manual-source warning classification.

## Validation
- Local full repository checkout unavailable: DNS/network access to GitHub is blocked in this runtime. Targeted helper behavior will be checked locally; GitHub Actions is the authoritative full check after push.
- No OCR candidate was integrated this cycle because the remaining cover/decorative OCR experiments were unreliable.
- Main, Production and release/signing untouched.


### Cycle 50 targeted-test correction
- The first local harness run exposed that the test evaluated the coverage formatter in a separate VM context from its helper, so the formatter could not resolve the helper function. The test now evaluates both extracted functions in one shared context. This is a test-harness fix, not an application defect.


### Cycle 50 unit-test fixes
- Shared VM helper setup now joins extracted functions with a real newline (not a literal backslash-n).
- The existing accessibility regression was updated to the new explicit OCR-source classification, which avoids showing an OCR confidence warning on manual cover transcriptions.


## Cycle 50 final source/CI addendum (1 December 2026)

- Independent source extraction with `pdftotext -layout`: Barhout 10,827 raw characters and 10,758 characters after trimming each page; 33 pages have a native text layer (pages 2–34), page 1 is image-only. The OCR index contains those 10,758 native characters plus 32 manually transcribed cover characters, total 10,790. The Cycle 32 PyMuPDF counts (10,611 raw / 10,577 trimmed) are retained as method-specific historical values, not treated as interchangeable.
- OCR CI candidate review: Barhout p.1 24 variants; best full-page result is 92% on only the website (1 word), while the title candidate is 61.7% mean / 59 median, 17 words, 7 below 55% and 4 below 40%. No candidate replaces the current manual cover transcription.
- Idrīsiyya p.41: 24 candidates; best mean 72.3%, median 85%, 263 words, 59 below 55%, 32 below 40%; not integrated/replaced. Bourdah p.78: 38 color-aware candidates; best mean 42.5%, median 47%, 45 words, 29 below 55%, 19 below 40%; remains image-only.
- Final-head CI on `39708ece5c1da97a2c9a210ec0405977f9fd350d`: push Run 46638085913 PASS (check/lint/typecheck, 117/117 tests, Android Debug build, artifact); PR Run 46638094447 PASS (Quality 117/117 + OCR candidates). PR Android job intentionally skipped; the push workflow produced the APK.
- Debug APK downloaded and verified: 29,548,928 bytes; SHA-256 `eebfc62d53d672034134ba42166358d5f1c4f324b09bcb040ddf95403a018548`. Artifact ZIP digest `sha256:52281298ced1011632bd185d74ddf543eb36fd72cef22095e15bf15fa28f63e`. OCR candidate ZIP digest `sha256:2a1760957ed6582f97d53c1430fc27cbb1b01c1caaaa3c9fd0e7f3ea2327b7dc`. No OCR candidate was merged into the index.


# Cycle 51 — Transparence de provenance des transcriptions historiques

## Audit
- Vérification du head Cycle 50 40264a64, PR #1 draft et des runs CI associés; aucune modification de main ou Production.
- L'index OCR contient 28 anciennes entrées Idrīsiyya (pages 1–5, 8 et 10–31) avec texte, mais sans moteur, méthode, direction, statut de vérification ni score documentés. Le lecteur les présentait comme « OCR/index disponible », sans avertissement de provenance explicite.
- Aucun score ou provenance n'a été inventé. Les textes existants ont été conservés byte-for-byte au niveau de leur valeur JSON; seuls les métadonnées ont été ajoutés.

## Implémentation
- Ces 28 entrées sont maintenant `legacy-indexed-text`, langue `ara`, direction `rtl`, confidence `null`, statut non vérifié et `quality.needsReview=true`.
- Source note précise que l'origine technique est inconnue et indique le scan `assets/idrissiya/NNN.jpg` à comparer.
- Le lecteur affiche « Transcription historique · provenance inconnue », un avertissement explicite et une note demandant une comparaison complète avec l'image.
- Les passages legacy ne sont pas faussement présentés comme OCR mesuré; aucun marqueur de confiance par mot n'est fabriqué.

## Tests
- Test de schéma: 28 pages legacy, liste exacte des pages, RTL/ara, confiance null, revue obligatoire, source/flags explicites et absence de tokens incertains fabriqués.
- Test d'accessibilité/UI: label de provenance et avertissement visibles pour les legacy transcriptions.
- Couverture textuelle du corpus reste 184/187 (98,4% de disponibilité). Cela n'augmente pas le taux de validation linguistique humaine.
- Tests complets, lint, typecheck, OCR CI et Android Debug à valider sur le head final après push.

## Gouvernance
- Branche `dev/pdf-text-reader`, PR #1 draft; aucune fusion, main/Production intactes; pas de release signée.
- Priorité suivante: finir l'audit de provenance des anciennes entrées Bourdah et Barhout, puis vérifier la robustesse de l'import PDF et de la sauvegarde des corrections en mode hors ligne.


## Cycle 51 addendum — Bourdah legacy OCR audit

- Extension de l'audit aux 85 pages textuelles de La Bourdah (pages 1–77 et 79–86): les anciennes entrées indiquaient « OCR arabe — uniquement pour La Bourdah », mais ne documentaient ni moteur, paramètres, score, direction ou statut de vérification.
- Les 85 transcriptions sont maintenant marquées `legacy-indexed-text`, arabe/RTL, confiance inconnue (`null`), revue obligatoire. Les notes de source indiquent les fichiers image exacts `assets/bourda/NNN.jpg` à comparer. Le texte n'a pas été corrigé, complété ou réécrit; aucun score ou token de confiance n'a été inventé.
- Le lecteur Cycle 51 affiche l'avertissement provenance inconnue pour Bourdah et Idrīsiyya legacy, tandis que les OCR récents, la couche PDF native et la transcription manuelle restent classés distinctement.
- Tests additionnels: liste exacte des 85 pages Bourdah legacy, métadonnées, confiance nulle, source et absence de tokens incertains fabriqués.
- Coverage availability stays 184/187 (98.4%); this is not a human-verification percentage.


## Cycle 51 addendum — Idrīsiyya OCR metadata completion

- Standardized 22 text-bearing Idrīsiyya entries that lacked an extraction classification (pages 6–7, 9 and 32–40, 42–51): `ocr-indexed`, Arabic/RTL, `verificationStatus=non vérifié`.
- Pages 6, 7 and 9 had word-level confidence markers but `quality.needsReview=false`; that mismatch is corrected. All 8 flagged words per page are below 40%, and the pages now require visual review.
- No OCR text, confidence values or word-level tokens were edited or regenerated. Only classification and review metadata were corrected.
- Additional regression test covers exact page set, source/engine metadata, RTL and review flags. Overall corpus text availability is unchanged.


## Cycle 51 addendum — Barhout native text direction

- Added explicit `direction=ltr` and `confidence=null` metadata to the 33 Barhout pages extracted from the native PDF text layer. This is metadata normalization only: no OCR score is claimed and no native text was changed.
- The manual cover transcription remains separately classified; the reader distinguishes it from native PDF extraction and OCR.
- Regression test asserts the 33 native pages are Turkish/Latin, LTR, have no OCR confidence score, and retain non-empty native text.


## Cycle 52 — Installation PWA résiliente (1 décembre 2026)

- Le cache Service Worker distinguait auparavant un ensemble d'assets obligatoires via `cache.addAll`; le PDF technique de 12,9 Mo était inclus dans le même lot. Une erreur réseau ou de quota sur ce PDF pouvait empêcher l'installation complète du worker, même lorsque l'app et l'index OCR étaient disponibles.
- L'installation cache maintenant séparément les assets essentiels du shell. Chaque asset requis est essayé, et toute défaillance empêche l'activation du nouveau worker (l'ancien reste en place). Le PDF technique est facultatif au pré-cache; son échec n'empêche pas l'installation et il pourra être récupéré à la demande.
- Cache versionné `miftah-reader-1.1.5`. Le cache OCR `miftah-offline-ocr-v1` reste préservé lors de l'activation.
- Tests de régression dédiés au scénario offline/quota pour le PDF optionnel et à l'échec d'un asset essentiel. Vérification CI requise après commit.
- Aucun contenu du corpus ni PDF source n'a été modifié. Main, Production, merge et APK release restent intacts.


### Cycle 53 — checkpoints PDF atomiques et protection des corrections (1 décembre 2026)

- Les checkpoints d'extraction et les écritures OCR/corrections mettaient auparavant à jour l'enregistrement complet à partir d'un instantané mémoire. Deux onglets ou opérations simultanées pouvaient donc écraser une correction plus récente ou le résultat d'une autre page.
- Les mises à jour de page lisent désormais le document le plus récent et écrivent uniquement la page cible dans une transaction IndexedDB read/write.
- Les checkpoints d'extraction préservent une correction manuelle ou un OCR plus récent; un OCR frais peut actualiser le texte brut tout en conservant la correction et en déclenchant le drapeau de relecture si la base a changé.
- Les erreurs d'extraction obsolètes ne remplacent plus une page déjà exploitable. La reprise et la finalisation mettent à jour les métadonnées sans réécrire les pages ni les octets du PDF.
- Tests de régression ajoutés pour les conflits manuels/OCR, les erreurs périmées, les reprises et l'usage du writer atomique. Les résultats CI seront vérifiés sur le commit.
- Aucune donnée source du corpus n'a été réécrite; main, Production, merge et APK Release restent intacts.


### Cycle 54 — écritures atomiques du corpus OCR (1 décembre 2026)

- Audit ciblé après Cycle 53 : les pages des PDF importés utilisaient bien le writer atomique, mais les enregistrements OCR des ouvrages (OCR, correction manuelle, effacement et journal d'échec) faisaient encore un `getDocument` puis un `putDoc` dans deux transactions séparées. Deux opérations simultanées pouvaient donc perdre une correction ou un texte OCR.
- Ajout d'un writer IndexedDB commun par livre/page : lecture du dernier record et écriture dans la même transaction `readwrite`. Les quatre opérations corpus passent désormais par ce writer.
- Les corrections manuelles, leurs bases et dates restent préservées pendant une nouvelle passe OCR; les erreurs OCR n'effacent pas le texte existant; l'effacement d'une correction n'invente pas de record si la page n'a jamais été sauvegardée.
- Test de régression vérifiant le writer transactionnel et l'absence de lecture/écriture séparées pour les quatre opérations. Corpus, images sources et textes indexés inchangés.
- Validation de référence avant ce cycle : commit `984c3d7e`, Quality PASS (`check`, ESLint, typecheck, 130/130 tests), Android Debug `assembleDebug` PASS et artifact disponible. Le nouvel APK sera validé sur le head de ce cycle.
- Aucun merge, déploiement Production, release signé ou publication APK. `main` reste au commit `93cc96b9`; PR #1 demeure Draft.


## Cycle 55 — tests IndexedDB réels et recherche RTL (1 décembre 2026)

- Ajout de `fake-indexeddb` comme dépendance de test et d'une suite d'intégration qui exerce les transactions IndexedDB réelles du lecteur : écritures OCR/correction simultanées, échec OCR concurrent, mutations de pages distinctes et effacement sans création d'enregistrement.
- Les scénarios vérifient que le texte OCR, la correction humaine et sa base restent cohérents quel que soit l'ordre de sérialisation des transactions. Aucun texte source n'est modifié par les tests.
- La normalisation de recherche ignore désormais le tatweel, les contrôles de jointure et les marques de formatage bidi, en plus des diacritiques déjà gérés. Cette normalisation ne s'applique qu'à l'index de recherche; les textes enregistrés restent inchangés.
- Les résultats de recherche exposent leur direction dominante et les aperçus arabes sont rendus avec `dir=rtl`; les aperçus sont tronqués par points de code pour éviter de couper une paire de substitution Unicode.
- Ajout de libellés accessibles au champ de recherche PDF, à l'éditeur de correction et à la zone de transcription.
- Validation CI du nouveau head requise après push. Aucun changement au corpus, aux images ou aux PDF source. Main, Production, fusion et release restent interdits.


## Cycle 56 — provenance affichée dans les résultats de recherche

- Les résultats de recherche des PDF importés indiquent maintenant l’origine de la page : couche PDF native, couche textuelle faible, OCR avec score ou confiance inconnue, correction manuelle, ou erreur d’extraction.
- Les résultats OCR restent explicitement marqués « à vérifier »; les corrections dont la base OCR a changé portent un avertissement.
- Les libellés sont accessibles dans le nom du bouton de résultat et le passage arabe/français conserve sa direction de texte.
- Tests de régression ajoutés pour les sources natives, faibles, OCR, corrections et erreurs, ainsi que l’intégration des résultats dans l’interface.
- La provenance n’altère ni le texte extrait ni les corrections enregistrées.

- CI correction: the provenance helper now has an explicit JSDoc record type after TypeScript checkJs reported property access on an inferred `object`.


### Cycle 57 — extraits de recherche centrés sur la correspondance (1 décembre 2026)

- Audit du head de développement, de `main`, de la Draft PR #1, des workflows Quality/OCR et de l'artifact Android Debug. `main` reste `93cc96b9` et le head de développement était `8d8dc8b1` avant ce cycle.
- Les résultats PDF affichaient toujours le début du texte (180 caractères) même lorsque le terme recherché apparaissait plus loin dans la page. L'extrait est désormais centré sur la première correspondance normalisée, avec contexte avant/après et ellipses si nécessaire.
- Le mapping normalisé vers offsets de source utilise les points de code Unicode pour éviter les coupures de paires de substitution et inclure les termes arabes diacrités sans modifier le texte original.
- Deux tests couvrent les correspondances éloignées, le contexte vers la fin d'une page, les diacritiques arabes, les emoji et la limite de 180 points de code.
- Commits : `724a1228` (fonction) et `5e212d3c` (tests). Validation Quality/OCR/Android attendue sur le nouveau head.
- Le build Android Debug précédent (`8d8dc8b1`) a réussi : artifact 28 500 246 octets, digest ZIP SHA-256 `16cc5638ffcdfa0e8acfd7f725c5e726dc3bf574718f68ad99a778538ba52230`. Il est expiré le 1 mars 2027. Les artifacts OCR précédents sont également disponibles.
- Aucun corpus, PDF source, scan ou transcription religieuse/technique n'a été modifié. Pas de merge, déploiement Production, release/signature APK.


### Cycle 58 — cohérence OCR français/arabe dans la CI (1 décembre 2026)

- Audit du pipeline de candidats OCR : le lecteur mobile utilisait déjà Tesseract `ara+fra`, et le préchargement offline incluait les modèles arabe et français, mais l'outil d'expérimentation/CI n'acceptait que `ara` ou `ara+eng` et n'installait pas le modèle français.
- `data/ocr_candidate.py` accepte maintenant `ara+fra` tout en conservant `ara` et `ara+eng` pour les autres scans.
- `reader-ci.yml` installe `tesseract-ocr-fra`, propose `ara+fra` comme défaut, valide les trois combinaisons et utilise `ara+fra` pour les candidats Idrīsiyya p.41 et Bourdah p.78. Barhout couverture garde `ara+eng` pour comparer les éléments latins.
- Tests Python étendus : choix de langues, package français installé, défaut et cibles PR. Le texte source, OCR index et images n'ont pas été modifiés.
- Commits : `145b02e4` (outil), `f02aa462` (workflow), `af46e83e` (tests). Validation CI en attente sur le nouveau head.
- Aucun merge, Production, APK release ou signature.


### Cycle 59 — build APK checksum and OCR candidate review (1 décembre 2026)

- Audit des derniers workflows sur head `a639cc22`: Push et Pull Request Quality + OCR candidats PASS; Android Debug PASS. Les deux jobs Android et OCR PR étaient volontairement skipped côté PR pour éviter double build; l'artifact APK vient du workflow push.
- APK Debug artifact vérifié par extraction : archive ZIP et APK interne passent `unzip -t`; l'APK contient `assets/public/pdf-reader.js`, `pdf-reader-core.js` et l'index OCR. Taille APK 29 557 347 octets; SHA-256 APK `dd50854e8f8ab1bb68678a7c23fc810f52e311d9cfd40a668a1193f4fdb40612`. Digest archive artifact `5238bb2883f5ba2dedf736b1f37e2257027f2c077e51b89731e814dc95abe1b3`. Artifact expire le 1 mars 2027. La signature n'a pas pu être vérifiée indépendamment car `apksigner` n'est pas installé dans l'environnement d'audit.
- OCR candidates PR (raw, non acceptés) : Idrīsiyya p.41 24 variantes; meilleur candidat moyen 71,9 / médiane 84,0, 264 mots, 63 mots sous 55 et 37 sous 40. Bourdah p.78 38 variantes; meilleur moyen 52,6 / médiane 56,0, 41 mots, 20 sous 55, 12 sous 40. Barhout couverture 24 variantes; résultat plein-page 17 mots, moyenne 61,7, 7 mots sous 55; les variantes de détection du seul filigrane donnent 90+ mais ne transcrivent pas le contenu. Aucun candidat n'est suffisamment fiable pour intégrer sans revue humaine.
- Artifact OCR candidat SHA-256 `c9609b2375f2c4d0fbaa868cf409483ee7a6d09fa3403c1f96119945ce841d50`; scans originaux embarqués dans l'artifact. Expire le 1 mars 2027.
- Fiabilisation workflow Android : builds sérialisés par ref et cancellation des builds obsolètes; exécution manuelle sur `main` refusée; APK contrôlé comme ZIP et checksum SHA-256 généré/vérifié, livré avec l'APK. Trois tests statiques de workflow ajoutés.
- Commits Cycle 59 : `d3f9b34f` (concurrence/checksum), `b7a2f359` (tests), `50182326` (assertion regex corrigée). Validation CI du head final requise.
- Aucun OCR candidat n'a été fusionné dans le corpus. Aucun changement Production, aucun merge, release ou signature APK.


### Cycle 61 — Unicode Arabic-script OCR quality (1 December 2026)

- Audit: the README was lagging behind the reported work; the Draft PR description records cycles through 59. Prior Cycle 60 claims were not directly represented in README, so this cycle verified current branch files/workflows rather than treating the README as authoritative.
- OCR quality and direction heuristics previously counted Arabic letters using a narrow BMP range (U+0600–U+06FF), missing valid Arabic-script extension letters (for example U+08A0–U+08B3). This could falsely flag valid extended-script OCR as noise and leave direction as auto.
- Both metrics now count Unicode letters by Script=Arabic/Latin, including extension blocks; ratios use code points rather than UTF-16 units. Digit-noise detection now includes Arabic-Indic and Persian digit forms.
- Regression tests cover Arabic Extended-A direction/quality, French-only and mixed Arabic-French text, and Arabic/Persian digits. The text is never altered by quality assessment.
- Reader Quality CI run 581 (46739964907) on code commit a80e008: check, lint, typecheck and 154/154 tests PASS. OCR candidate generation is still running; the PR workflow skips Android Debug. The separate push-triggered Android workflow is not enumerable through the available GitHub Actions connector, so its APK status/artifact cannot be confirmed in this cycle.
- No corpus OCR/index, scan, or source PDF was changed. Main, Production, merge and release remain untouched.


## Cycle 62 — Search preview for multi-term queries (1 December 2026)

- Audit found the preview helper used an over-escaped whitespace regex, so a multi-term search with non-adjacent hits was treated as one phrase when selecting the snippet anchor. The search page matching itself was unaffected.
- Corrected the split to whitespace terms and removed a duplicate JSDoc line.
- Added a regression test with separated Arabic context and non-adjacent Latin terms; it asserts the preview is anchored on the first search term, retains the RTL direction, and indicates omitted context.
- Changes are isolated to search-preview logic/tests; no OCR corpus, scans, PDF sources, manual corrections, or production assets were changed.
- Quality/OCR/Android CI will validate the final development head. Main and Production remain untouched; PR #1 stays Draft and unmerged.



## Cycle 75 — OCR ciblé du Kashkūl technique (2 décembre 2026)

- Le workflow manuel accepte le document `technique` et contrôle que `assets/technique.pdf` contient exactement 216 pages.
- Poppler rend uniquement la page sélectionnée à 180 DPI; le pipeline ne rasterise pas les 216 pages simultanément.
- Tesseract compare les variantes de prétraitement en arabe, arabe/anglais ou arabe/français.
- Chaque candidat conserve la provenance du PDF (chemin, numéro de page, SHA-256), l'image rendue et le hash du texte OCR.
- Les candidats restent expérimentaux et nécessitent une revue humaine; aucun ajout automatique à `data/ocr-index.json`.

## Cycle 76 — Géométrie OCR et ordre des mots (2 décembre 2026)

- Les candidats OCR conservent désormais, lorsque Tesseract les fournit, les boîtes englobantes des mots et les identifiants de bloc/paragraphe/ligne/mot.
- L'ordre des mots est explicitement déclaré comme l'ordre de sortie Tesseract.
- Les dimensions et le SHA-256 de chaque variante prétraitée sont enregistrés pour relier correctement les coordonnées à leur image.
- Les géométries incomplètes ou invalides sont omises; aucune coordonnée n'est estimée.
- Les coordonnées sont celles de l'image prétraitée et ne doivent pas être superposées au PDF original sans transformation inverse. Aucune reconstruction automatique de tableau n'est effectuée.
- Tests Python ajoutés pour l'ordre, les boîtes, les identifiants de ligne, les coordonnées invalides et la provenance de variante.
- Aucun PDF, scan, index OCR, texte religieux ou correction manuelle n'a été modifié.


### Cycle 77 — coordonnées OCR remappées vers le scan source (2 décembre 2026)

- Les boîtes Tesseract restent disponibles dans l'espace exact de la variante prétraitée.
- Une matrice affine remappe désormais les boîtes vers les pixels de l'image source en tenant compte des rotations 0/90/180/270, du recadrage et de l'agrandissement.
- Chaque mot peut fournir `sourceBbox` et `sourceBboxNormalized`; les coordonnées invalides ou hors image sont omises.
- Les coordonnées du Kashkūl se rapportent au rendu Poppler de la page à 180 DPI, pas directement aux points PDF. Une future superposition PDF.js devra appliquer la transformation de page correspondante.
- Le texte brut, l'ordre Tesseract, les scores et les corrections restent inchangés; aucun réordonnancement RTL ni reconstruction de tableau n'est effectué.
- Tests Python ajoutés pour l'agrandissement, le recadrage, les quatre rotations, les coordonnées normalisées et les transformations invalides.
- Aucun PDF source, index OCR ou texte religieux/technique n'a été modifié.
- Le workflow Pull Request génère aussi automatiquement un candidat OCR de la page 50 du Kashkūl (216 pages), en arabe/français; le rendu reste limité à cette page et le candidat demeure non intégré.


### Cycle 78 — géométrie OCR dans le lecteur Android

- Les mots Tesseract des PDF importés et des pages-images du corpus sont désormais conservés avec leur confiance, leur ordre et leurs boîtes normalisées par rapport à la page rendue.
- Les géométries sont bornées (5 000 mots maximum par page), assainies à la lecture/restauration et conservées dans IndexedDB avec le texte OCR brut. Les corrections manuelles restent séparées et ne déplacent ni ne réécrivent les boîtes de la source OCR.
- Le mode « PDF original » superpose les rectangles des mots dont la confiance est inconnue ou inférieure à 55 %, avec une annonce accessible. Les coordonnées normalisées suivent la page même lorsque le canvas est redimensionné à l'écran.
- La superposition reste indicative : chaque mot doit être vérifié visuellement; aucune correction, réorganisation ou reconstruction de tableau n'est effectuée.


## Cycle 80 — relier une zone OCR au texte (2 décembre 2026)

- Dans le mode « PDF original », chaque rectangle OCR incertain est maintenant un bouton accessible. Le toucher ou l'activation clavier ouvre le mode texte, lance une recherche sur le token reconnu et met en évidence sa première occurrence exacte si elle existe.
- La recherche documentaire existante peut normaliser la requête pour retrouver des pages; la mise en évidence du mot reste une correspondance littérale, sans modifier le texte arabe/français.
- Le lecteur garde les boîtes attachées à la page d'origine; une correction manuelle reste distincte et n'est jamais utilisée pour déplacer les zones OCR.
- Inventaire technique corrigé : `assets/technique.pdf` contient 216 pages, et non 70. La mesure initiale de 70 pages dans `docs/pdf-reader-audit.md` est explicitement supersédée.
- Tests : `npm run check`, `npm run lint`, `npm run typecheck`, `npm test`; les validations GitHub Actions sont déclenchées par le push/PR.
- Aucun PDF source, scan ou index OCR n'a été modifié. PR Draft, main et Production restent intactes; pas de Release APK.

## Cycle 82 — navigation bidirectionnelle OCR

Le lecteur PDF permet de sélectionner un mot dans le texte OCR et de retrouver sa boîte exacte sur le scan original. Le mapping est littéral, sensible aux occurrences et désactivé pour les corrections manuelles; aucun texte source n'est normalisé ou réécrit. Voir `docs/cycle82-text-to-scan-navigation.md`.

## Cycle 83 — historique local des corrections manuelles

- Les corrections successives du corpus et des PDF importés sont archivées localement dans IndexedDB, séparément du texte OCR natif.
- Chaque version conserve le texte exact saisi, sa base OCR et sa date; aucune normalisation Unicode, correction linguistique ou réécriture n'est appliquée.
- L'historique est borné aux 20 dernières versions par page pour maîtriser le stockage mobile.
- L'interface expose les versions précédentes et permet de restaurer explicitement une version; restaurer ne modifie jamais le texte OCR brut.
- L'effacement/restauration de la source archive la correction en cours plutôt que de la perdre.
- Les sauvegardes JSON du corpus incluent l'historique OCR/corrections via la projection IndexedDB assainie.
- Les versions restent locales à l'appareil; aucune synchronisation distante ni Preview n'est activée.
