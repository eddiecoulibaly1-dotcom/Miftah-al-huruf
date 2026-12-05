# Miftah al-Huruf — audit du lecteur PDF/OCR

**Date : 29 novembre 2026.**

## État Git et préservation
- `main` : commit `93cc96b9ee65f8d6fcd57d9076ce34607fd9365b` (intact).
- Branche de développement : `dev/pdf-text-reader`; PR #1 Draft ouverte, non fusionnée.
- Aucun changement Main/Production. Clone local via Git impossible dans cette session (DNS GitHub indisponible); les tests sont exécutés par GitHub Actions.

## Audit des PDFs source
Les trois PDFs originaux existent dans la Bibliothèque de fichiers, mais ne sont pas intégrés au dépôt/app (pour éviter ~25,5 MB supplémentaires dans l'APK). Le dépôt contient les images de page, complètes, et la vision originale image reste disponible.
- **Bourdah** — 9,896,635 octets; 87 pages; aucune couche texte extractible; images de page présentes. SHA-256 `dcefb612e6f843a6cb624873a53ed9cb6e4ddac7224d9efc90bf3598d4e91789`.
- **Idrīsiyya** — 8,616,779 octets; 66 pages; aucune couche texte extractible; images de page présentes. SHA-256 `7555ad157c266227dcad778df7dbc9bd5c9c0e6003dcbe8bc959cdccc2aa4def`.
- **Barhout** — 6,741,389 octets; 34 pages; 33 pages ont une couche textuelle Latin/Turc (10,758 caractères selon l’extraction Library utilisée dans ce cycle), aucune couche arabe; images de page présentes. SHA-256 `ceb9e6ccca7ec8024aa9e5943abc7b14ba0910c4f79005aa0a0addf10465538b`.
- Source technique `assets/technique.pdf` : **216 pages** (12 896 270 octets, PDF 1.5); 215 pages contiennent des images. L'audit Poppler du 2 décembre 2026 relève 74 pages avec au moins un caractère extractible, mais seulement 6 pages avec au moins 20 caractères et 3 pages avec plus de 40 caractères. Le décompte initial de 70 pages était erroné et est remplacé par cette mesure vérifiée. SHA-256 : `b7964a0cca6b57f0fc8cba5c6abbad5c5e2f6d8fef72cfb13e8ac55c4eb45f57`.

## Couverture OCR préindexée au début de cet audit
- Bourdah : 85/87 pages non vides; OCR existant sans confidence/token-level uncertainty.
- Idrīsiyya : 31/66 pages non vides.
- Barhout : 0/34 pages préindexées; OCR à la demande. La couche PDF existante (quand le PDF source est disponible) est Turkish/Latin, pas Arabic.
- Les textes OCR sont des reconnaissances automatiques, non corrigées; une faible confiance doit être signalée et comparée à l'image.

## Architecture et tests
- PDF.js 4.10.38 : rendu fidèle, extraction de couche texte page par page.
- Tesseract.js 5.1.1 : OCR local `ara+fra` pour pages scannées, progression et confiance.
- IndexedDB : PDF importés, texte OCR, corrections manuelles, erreurs de page; localStorage backup.
- Service Worker/Cache Storage : préparation explicite des ressources OCR; readiness report conservateur.
- CI : `npm run check`, `npm test`, build Android debug `assembleDebug` + artifact.

## CI connue (head 4fab46d)
- Run 46312829457 — Quality PASS et Android Debug PASS.
- Artifact debug APK : 28,415,610 octets; SHA-256 `2dc9ab2c3d539655b1db72f7b78f5f1547fcce2ed9eda577760e7dc43bca6322`; expiration 27 février 2027.
- Vercel : aucun projet Git lié trouvé pour ce dépôt; Preview absente. Test Android appareil et mode avion non attestés.

## Prochaines priorités
1. Préindexer OCR arabe avec confidence pour les pages Idrīsiyya/Barhout, en préservant le texte source PDF Latin/Turc séparément.
2. Re-OCR Bourdah depuis le PDF original haute résolution et comparer à l'index actuel; ne remplacer les textes que si l'évaluation montre un gain.
3. Tester préparation OCR réellement hors connexion sur PWA et APK (action manuelle/device nécessaire).
4. Évaluer OCR natif Android seulement après mesures performance/mémoire/qualité.

## Ré-OCR local réalisé dans ce cycle
- Trois pages Idrīsiyya (6, 7, 9) ont été remplacées par Tesseract 5.5.0 `ara+fra`, 140 DPI; confidence 76.8–86.3. Les mots à confiance faible sont listés pour surlignage inline.
- Les pages 1–5, 8 et 10 ne sont pas remplacées dans cette passe, car le gain n'était pas clair. OCR non corrigé; comparer à l'image.

## Couche texte Barhout intégrée au lecteur hors ligne (29 novembre 2026)
- La couche textuelle native du PDF source a été extraite page par page et ajoutée à l’index embarqué pour les pages 2–34 : 33 pages, 10 758 caractères selon l’extraction Library, langue marquée `tr-Latn`. Le texte reste brut, sans correction ni traduction automatique.
- La page 1 n’a pas de couche texte. Une passe OCR Tesseract 5.5.0 `ara+fra` à 180 DPI (PSM 3/6/11) a donné une confiance moyenne d’environ 41–49 % et seulement des fragments; elle n’est pas préindexée afin d’éviter un texte trompeur. OCR à la demande et correction manuelle restent disponibles.
- L’interface indique maintenant explicitement « Texte natif PDF · turc/latin » et n’applique pas l’heuristique « faible OCR » à ces pages. Elle affiche un avertissement de provenance, sans suggérer une transcription OCR.
- La correspondance des pages 2–34 a été vérifiée sur les marqueurs de page de l’extraction. Les pages images d’origine restent la référence visuelle; le PDF source n’est pas ajouté à l’APK.

## Ré-OCR exploratoire Bourdah (29 novembre 2026)
- Pages 2–10 testées à 180 DPI, `ara+fra`, PSM 3 et 6 : résultats fragmentaires, confiance généralement faible (≈28–61 %). Les pages de couverture/titre peuvent produire des scores plus hauts sans être une transcription utile.
- Pages 5–6 testées à 300 DPI, arabe seul, PSM 6/11/13 : ≈23–42 %, texte calligraphique très mal reconnu.
- Aucun remplacement de l’index Bourdah n’a été fait dans cette passe. Les pages restent accessibles en image fidèle et OCR à la demande; le texte religieux n’est pas reconstruit ni corrigé à partir d’un OCR incertain.

## Fiabilité CI — correction confidence-highlighting (29 novembre 2026)
- Les échecs CI précédents ont révélé des regex Unicode property escapes double-échappées dans le helper de surlignage, ce qui empêchait la correspondance arabe/française et faisait échouer les tests 13–15.
- Le correctif a été appliqué; le run PR 125 sur le commit `dbb4f392` a validé `npm run check` et `npm test`. Build Android debug encore en cours à la rédaction.
- Un import manquant de `highlightUncertainTokens` dans `pdf-reader.js` a également été corrigé; `node --check` passe sur le head courant.

## Recherche texte Barhout — normalisation turque (29 novembre 2026)
- Le moteur de recherche normalise désormais les accents latins et les I turcs pointés/non pointés dans la clé de recherche (ex. `İmamı` → `imami`). Cette normalisation ne modifie jamais le texte affiché ni les corrections sauvegardées.
- Test de régression ajouté pour les recherches turques et pour la normalisation arabe déjà en place.


## Direction RTL et CI Android — 29 novembre 2026
- Ajout d'une détection de direction par script dominant (arabe/latin) pour les pages PDF importées et OCR; texte neutre/ambigu garde `dir=auto`.
- Direction conservée dans les métadonnées de page, projection IndexedDB et restauration de source; corrections manuelles recalculent la direction sans toucher au contenu.
- Tests de régression pour arabe, latin, texte neutre et mélange équilibré.
- CI Android: cache Gradle et retries bornés (3 essais) uniquement pour erreurs réseau/throttling identifiées (HTTP 429/5xx, timeout, DNS, reset). Les erreurs de compilation non transitoires échouent immédiatement.


## Détection de couches texte PDF faibles — 30 novembre 2026
- Ajout d'une évaluation conservatrice de la couche texte native : longueur courte, densité de lettres, caractères de remplacement et caractères de contrôle sont signalés.
- Le texte extrait n'est jamais supprimé ni réécrit; une couche faible reste visible, mais la page est proposée comme candidate OCR. L'utilisateur peut comparer l'image originale, lancer OCR et restaurer la source.
- La qualité est un indicateur heuristique, pas une certification linguistique; les pages numériques/tableaux peuvent être signalées pour revue.
- Tests de régression couvrent texte français/arabe propre, couche courte, chiffres, caractères de remplacement/contrôle, conservation du texte et RTL.
- Ajout de lint ESLint et typecheck ciblé sur le module de logique PDF pur JavaScript; CI Quality et Android incluent ces checks.


## CI Android platform idempotence — 30 novembre 2026
- Le run PR 131 a échoué avant Gradle : le cache restaure `android/.gradle`, créant le dossier `android`, puis `npx cap add android` refuse de réajouter la plateforme.
- Les deux workflows vérifient maintenant les marqueurs du vrai projet natif (`android/gradlew` et `android/app`). Si seuls des fichiers cache partiels existent, le dossier est nettoyé avant d'ajouter Android; sinon la plateforme est réutilisée.


## Cycle 10 — manual-correction preservation
- OCR merge logic is centralized in the tested pure helper \`mergeOCRPageResult\`.
- Re-OCR retains a saved correction and its timestamp/base text instead of nulling it. If the new OCR differs from the correction base, the reader displays a review warning; no automatic merge or rewriting is performed.
- Text display, search and TXT export prefer the saved correction when present. OCR uncertainty highlights are not applied over the manual correction overlay.
- Restoring the original PDF text layer clears correction metadata explicitly.
- Added three regression tests for correction retention, stale-base warning state, and corrected-text search.


## Cycle 11.2 — synchronisation de l’état des corrections (30 novembre 2026)
- Après sauvegarde d’une correction OCR de page du corpus, l’UI met à jour immédiatement le cache local IndexedDB en mémoire, pour afficher la date et l’état de revue sans attendre un rechargement.
- Après restauration du texte OCR, l’UI remplace également son état local par le record nettoyé, évitant d’afficher une correction ou une alerte périmée.
- Aucun texte source/OCR n’est modifié par ces opérations de synchronisation.


## Cycle 12 — restauration des corrections depuis les sauvegardes (30 novembre 2026)
- Audit de la fonction d'import de sauvegarde: elle ré-enregistrait les records OCR via `saveCorpusOCR`, mais cette fonction ne prenait pas en compte les corrections manuelles présentes dans le record importé. Une correction présente dans un backup pouvait donc être ignorée si IndexedDB local n'en contenait pas déjà une.
- `mergeCorpusCorrectionMetadata` accepte maintenant un record entrant: une correction non-null provenant du backup est prioritaire, avec conservation de sa base et de son timestamp; si le backup n'apporte pas de correction, une correction locale existante est conservée.
- Le statut `correctionNeedsReview` est recalculé par comparaison avec la transcription OCR actuelle; aucune fusion de texte ni correction automatique n'est effectuée.
- `saveCorpusOCR` transmet le record entrant au helper de fusion.
- Deux tests de régression ajoutés (correction restaurée depuis backup; correction locale conservée si backup sans correction).
- Main et Production inchangées; validation CI à attendre sur le commit de ce cycle.


### Validation locale — Cycle 12
- Smoke test Node 22 exécuté sur les trois scénarios de fusion de corrections: incoming backup correction prioritized, existing local correction retained when the incoming backup has no correction, and empty correction state. **3 assertions passed**.
- GitHub Actions run for commit `a5afb3c97d34aee7f6f3af1b5df884afd5210dd6` was not created yet. The runtime cannot clone the repository (DNS resolution of github.com unavailable), and the available GitHub connector exposes run inspection/re-run but no workflow dispatch. Full npm checks and APK build therefore remain pending; do not claim CI success for this commit.


## Cycle 14 — validation des clés de sauvegarde et import partiel sécurisé (30 novembre 2026)
- Ajout d'une validation stricte des clés corpus `book-page` : livres connus seulement et limites 87/66/34 pages; les clés malformées, inconnues, avec zéro/leading zero ou hors plage sont rejetées.
- `saveCorpusOCR`, correction, clear et échec OCR refusent désormais les cibles hors corpus, empêchant l'écriture de records arbitraires dans IndexedDB.
- Le JSON d'export est restauré via une liste explicite de champs plutôt que `Object.assign` sur l'état; les maps OCR/corrections sont filtrées, bornées et assainies (texte non-string/oversized rejeté, confidence 0–100, uncertain words valides, qualité/horodatage nettoyés, unknown fields supprimés).
- La restauration est partielle et tolérante : pages valides restaurées indépendamment; erreurs de page comptées sans interrompre le reste du backup.
- 3 tests de régression ajoutés : limites de page/clé, filtrage OCR map hostile/malformed, corrections map string-only.
- Vérification appareil Android et test mode avion restent manuels; aucun merge, Production ou release.


## Cycle 14 — OCR expérimental Idrīsiyya page 32
- Les originaux Bourdah (9,896,635 octets) et Idrīsiyya (8,616,779 octets) ont été retrouvés dans la Bibliothèque et matérialisés pour l'analyse locale. Le blocage « sources manquantes » était donc une limitation de recherche, pas une absence des fichiers.
- OCR exploratoire Arabic-only, Tesseract 5.5.0, 180 DPI, PSM 6 sur Idrīsiyya pages 32–34 : page 32 moyenne 79.9 / médiane 91 (190 mots; 30 tokens <55, 15 <40); page 33 moyenne 73.2 (52 <55); page 34 moyenne 69.8 (60 <55). Pages 33–34 restent non intégrées car plus bruitées.
- Page 32 ajoutée comme transcription candidate, jamais corrigée manuellement, avec provenance explicite, confidence, quality.needsReview=true, et 15 tokens très faibles surlignables (<40). Le lecteur continue d'avertir de vérifier l'image source; aucun texte natif ou correction humaine n'est remplacé.
- Un test de corpus vérifie provenance, score, nombre de marqueurs incertains et absence de champ correction.


## Cycle 15 — cache hors ligne validé par contenu (30 novembre 2026)
- Audit : `preloadOfflineAsset` acceptait tout résultat déjà présent dans Cache Storage sans vérifier HTTP status, type opaque, contenu vide ou page HTML d'erreur; cela pouvait afficher « prêt hors ligne » avec des ressources invalides.
- Nouvelle validation streaming non destructive : réponse HTTP 2xx, non opaque, body non vide, MIME cohérent pour scripts/WASM, rejet HTML; modèles `.traineddata.gz` vérifiés par signature gzip. Le body original n'est pas consommé.
- Une entrée cache invalidée est supprimée puis re-téléchargée; seules les réponses vérifiées sont stockées.
- Vérification Tesseract core désormais réelle : wrapper JS + WASM dans cache et contenus valides; suppression des paires invalides; comparaison du préfixe de version exact (évite 5.1.1/5.1.10).
- Tests ajoutés : 3 nouveaux tests (réponses cache invalides, signature gzip, version exacte). CI à déclencher sur le nouveau commit; aucun test Android appareil réel.

- CI Run 153 exposed a Node 22 stream-tee issue: awaiting `reader.cancel()` on a cloned Response could remain pending. Cancellation is now fire-and-forget after reading the first chunk; the quality suite will be rerun.


## Cycle 16 — OCR Idrīsiyya pages 33–34, candidates non vérifiées (30 novembre 2026)
- Matérialisation du PDF original de 66 pages (8.62 MB) et rendu local 180 DPI; Tesseract 5.5.0 arabe. Les prétraitements contrastés ont été comparés, sans correction manuelle.
- Page PDF 33 (numéro imprimé 32) : seuil adaptatif Gaussian 39/7, PSM 6; confiance 79.4, médiane 91, 179 tokens; 28 tokens <55, 16 <40. Candidate intégrée, texte source non réécrit.
- Page PDF 34 (numéro imprimé 33) : CLAHE + Otsu, PSM 6; confiance 78.0, médiane 91, 207 tokens; 34 tokens <55, 23 <40. Candidate intégrée, texte source non réécrit.
- Les deux pages sont explicitement non vérifiées, marquent les tokens faibles et demandent comparaison visuelle; aucune correction/paraphrase. Test de corpus vérifie provenance, confiance, incertitudes et absence de correction.


## Cycle 17 — OCR Idrīsiyya pages 35–36, candidates non vérifiées (30 novembre 2026)
- Page PDF 35 (printed 34): Arabic Tesseract 5.5.0, 180 DPI, PSM 6, adaptive Gaussian 39/7; avg 76.2, median 90, 205 tokens, 37 under 55, 24 under 40. Integrated as unverified candidate with exact output and uncertainty markers.
- Page PDF 36 (printed 35): 180 DPI, PSM 6, Otsu; avg 77.7, median 90, 231 tokens, 33 under 55, 21 under 40. Integrated as unverified candidate with provenance.
- No manual correction, paraphrase, or replacement of source images. Tests verify candidate metadata and that uncertainty highlighting preserves exact OCR text.


## Cycle 22 — OCR Idrīsiyya pages 43–46 (30 novembre 2026)

- Source PDF originale retrouvée dans la Bibliothèque et matérialisée pour le traitement; SHA-256 confirmé : `7555ad157c266227dcad778df7dbc9bd5c9c0e6003dcbe8bc959cdccc2aa4def` (66 pages, scans sans couche texte).
- Pages 43–46 rendues à 180 DPI, prétraitement contraste/netteté léger, seuil Otsu et Tesseract 5.5.0, langue arabe `ara`, PSM 6. Les recadrages sont documentés par page; page 44 conserve l’en-tête, pages 43/45/46 le retirent.
- Pages 43–46 ajoutées comme **OCR brut non vérifié**, avec confiance, médiane, nombre de mots et liste des mots sous 55% (surlignage sous 40%). Aucun texte corrigé, paraphrasé ou reconstruit manuellement.
- Confiances : page 43 84,2% (22 mots <55%, 7 <40%); page 44 85,7% (16 <55%, 15 <40%); page 45 81,9% (29 <55%, 23 <40%, avertissement renforcé de vérification intégrale); page 46 86,6% (14 <55%, 10 <40%).
- Couverture OCR Idrīsiyya : **45/66 pages** (68,2%); page 41 et pages 47–66 restent sans texte OCR.
- Amélioration de la mise en évidence des incertitudes : si le nombre d’occurrences OCR ne correspond pas au texte, toutes les occurrences correspondantes sont surlignées avec la plus faible confiance connue, au lieu de supprimer le signal d’incertitude. Cela préfère les avertissements supplémentaires aux passages potentiellement non signalés.
- Tests de régression ajoutés pour l’alignement ambigu des mots répétés, la préservation exacte du texte, les métadonnées et les marqueurs OCR des pages 43–46.
- Prochaine priorité : OCR pages 47–48; relecture manuelle sur image reste nécessaire avant citation ou utilisation du texte.


## Cycle 23 — OCR Idrīsiyya pages 47–48 (30 novembre 2026)

- PDF original matérialisé depuis la Bibliothèque et vérifié: SHA-256 \`7555ad157c266227dcad778df7dbc9bd5c9c0e6003dcbe8bc959cdccc2aa4def\`, 66 pages. Les pages PDF 47 et 48 n'ont pas de couche texte native.
- Page 47: 180 DPI, Tesseract 5.5.0 arabe, PSM 4, Otsu, recadrage 6% haut pour exclure l'en-tête; confiance 86,0, médiane 92, 221 mots, 11 sous 55%, 6 sous 40%.
- Page 48: 180 DPI, Tesseract 5.5.0 arabe, PSM 6, adaptatif Gaussian 35/11, recadrage 7% haut; confiance 87,3, médiane 92, 205 mots, 9 sous 55%, 4 sous 40%. Le prétraitement adaptatif récupère le passage sur la المحبة qui était absent dans une variante Otsu.
- Les deux pages sont ajoutées comme **OCR brut non vérifié**, avec méthode, confiance, direction RTL et mots incertains. Aucun texte n'a été corrigé, paraphrasé ou reconstruit. Les marqueurs demandent de comparer l'image avant toute citation.
- Tests de corpus ajoutés: provenance, méthode, direction, compte de mots, seuils de confiance, absence de correction manuelle et conservation exacte du texte lors du surlignage.
- Couverture Idrīsiyya: **47/66 pages (71,2%)**; pages 41 et 49–66 restent sans transcription. La prochaine cible est la page 49, en gardant la page 41 pour une tentative de prétraitement séparée.


### Cycle 23.2 — OCR Idrīsiyya page 49

- Page PDF 49 rendue à 180 DPI; aucune couche texte native. Tesseract 5.5.0 arabe, PSM 6, adaptatif Gaussian 35/11, recadrage 6% haut: confiance 87,2, médiane 92, 238 mots, 12 sous 55%, 9 sous 40%.
- Candidate OCR ajoutée en brut avec provenance, RTL, liste d'incertitudes, et statut non vérifié. Les erreurs évidentes restent non corrigées; comparer à l'image source avant citation.
- Couverture portée à **48/66 pages (72,7%)**; pages 41 et 50–66 restent sans transcription.


## Cycle 24 — Idrīsiyya page 50 OCR candidate (30 novembre 2026)

- Re-materialized the original 66-page PDF from Library and rendered page 50 at 180 DPI. Source scan visibly contains Arabic text; no text layer was used.
- Compared Otsu and adaptive Gaussian (35/11) with Tesseract 5.5.0 Arabic, PSM 4 and 6, using a 6% top crop to exclude the running header. Best mean confidence: adaptive Gaussian 35/11, PSM 6 — 87.8% average, 92% median, 173 words, 8 words below 55%, 7 below 40%, 911 characters.
- Added the raw OCR candidate to the index. Direction RTL, provenance, uncertainty tokens and manual-verification flags are retained. The OCR text was not manually corrected, paraphrased or reconstructed; compare it against the scan before citation.
- Page 50 remains explicitly unverified. The visible scan's last line is truncated at the page boundary and the OCR ends at the same continuation phrase; this is not treated as an inferred completion.
- Coverage now **49/66 pages (74.2%)**; page 41 and pages 51–66 remain without transcription.
- Regression test verifies the raw text length, confidence, counts, provenance, RTL, flags, absence of a correction field, and exact-text-preserving uncertainty highlighting.
- Source PDF SHA-256: `7555ad157c266227dcad778df7dbc9bd5c9c0e6003dcbe8bc959cdccc2aa4def`.


## Cycle 25 — Idrīsiyya page 51 OCR candidate (30 novembre 2026)

- Matérialisé à nouveau le PDF source original (66 pages; SHA-256 déjà vérifié dans l'audit), rendu la page 51 à 180 DPI.
- Comparaison prétraitements : Adaptive Gaussian 35/11, PSM 6, recadrage 6,5% haut (85,5%, médiane 92%, 245 mots, 18 sous 55%, 9 sous 40%); Otsu, PSM 6, même crop (retenu : 86,7%, médiane 92%, 246 mots, 15 sous 55%, 7 sous 40%, 1 295 caractères). Une variante CLAHE/recadrage 7,5% a dégradé le rappel et n'a pas été retenue.
- Texte OCR brut intégré avec source, direction RTL, confidence et 15 mots incertains; statut non vérifié. Aucun mot n'a été corrigé, reconstruit ou paraphrasé. Le lecteur doit permettre de comparer la transcription à l'image assets/idrissiya/051.jpg.
- Couverture portée à **50/66 pages (75,8%)**; pages 41 et 52–66 restent à traiter.


## Cycle 27 — Idrīsiyya page 53 OCR candidate (30 novembre 2026)

- CI source artifact: `assets/idrissiya/053.jpg`, 692×519 px, SHA-256 `667336b4ec3908993b8a8a60511e21d0856e6a55e7e0c9c9e771b1262d06dbc1`. The scan is sideways; source was retained unchanged.
- Added orientation-aware candidate preprocessing: landscape images are rotated 90° counter-clockwise for OCR; method names and `rotationDegrees` record the transform. Landscape candidates also evaluate PSM 3. Portrait preprocessing remains unchanged. Source dimensions and hash refer to the original image.
- CI compared 36 variants. Highest average-confidence Otsu/PSM 3 (75.0%, 87 median) produced only 143 words and missed much of the lower text. The more complete adaptive Gaussian 71/22 + Lanczos 2×, crop 6.5%, PSM 3 candidate was selected for indexing: **71.5% mean, 84 median, 259 words, 57 <55%, 37 <40%**.
- Raw OCR is integrated as **low-quality, unverified** text, explicitly warning that it is incomplete and error-prone. The scan remains the source; no corrections, paraphrases or reconstructed text were added. The end is truncated at the page boundary.
- Raw OCR SHA-256: `06b9fcef109cec877ea50ec49b282c88294f6b04f754bd53c53e4b25c7ec01f5`. Source-image SHA-256 is preserved in the index. Regression tests verify both hashes, rotation, RTL, confidence/count metadata, and uncertainty counts.
- Coverage: **52/66 (78.8%)**. Page 41 and pages 54–66 remain blank/not indexed.
- CI Run 268 (temporary validation PR #4) Quality: **57/57 tests PASS**, OCR candidate tests PASS, Android Debug build PASS. APK artifact verified: 29,512,376 bytes, SHA-256 `42a9e01135c8f33b8935fed69554b4e0d647ec61fe15491973ddc09f0ef1fd10`. The temporary PR was closed without merging; no Production/release action.


## Cycle 63 — normalisation des variantes persanes en recherche (1 décembre 2026)

- L'audit du lecteur a relevé que les formes clavier persanes `ک` (keheh) et `ی` (yeh) n'étaient pas normalisées vers les lettres arabes `ك` et `ي` lors de la recherche. Les OCR peuvent produire ces variantes, même dans un corpus arabe.
- La normalisation de recherche prend désormais en charge ces deux variantes, uniquement pour la clé de recherche. Le texte affiché, indexé et sauvegardé reste inchangé.
- Test de régression : requête en variantes persanes ↔ texte arabe, diacritiques, page retrouvée, texte source inchangé.
- Validation à attendre sur GitHub Actions; aucune transcription du corpus n'est modifiée.


## Cycle 64 — recherche des ligatures arabes de présentation (1 décembre 2026)

- L'audit a relevé que la normalisation de recherche en NFC ne développait pas les formes de présentation Unicode arabes, notamment la ligature Allah (U+FDF2) et lam-alef (U+FEFB/U+FEFC). La recherche pouvait donc manquer ces glyphes OCR malgré un texte visuellement lisible.
- La clé de recherche passe maintenant en NFKC avant les normalisations arabes existantes. Cela développe les formes de présentation/compatibilité pour la recherche seulement; la transcription source, l'affichage, les corrections et les exports ne sont pas réécrits.
- Test de régression ajouté pour les ligatures Allah et lam-alef, la recherche multi-termes, la direction RTL et la conservation exacte des caractères source.
- Modifications : `pdf-reader-core.js`, `tests/pdf-reader-core.test.js`. CI GitHub Actions attendue après le push; aucun OCR du corpus n'est modifié.


## Cycle 65 — accessibilité de la navigation PDF (2 décembre 2026)

- L'audit du lecteur a relevé que les boutons de navigation de page n'étaient représentés que par les chevrons ‹ et ›, sans nom accessible explicite. Les contrôles A−/A+ des lecteurs PDF importé et du corpus n'avaient pas non plus de libellé vocalisé.
- Ajout de noms accessibles et d'attributs title aux commandes page précédente/page suivante et réduction/augmentation de taille du texte.
- Le compteur de page est maintenant une région live polie et atomique, annoncée sous la forme « Page courante X sur Y » lorsque la navigation change.
- Ajout d'un test de régression dédié à ces contrôles.
- Aucun texte OCR, scan, PDF source ou correction utilisateur n'a été modifié. Aucun déploiement ni release.


## Cycle 66 — sérialisation des travaux OCR partagés (2 décembre 2026)

- Audit du head `77ac4eac`: le lecteur partage un unique worker Tesseract et son callback logger consulte une variable globale `ocrProgressListener`. Deux appels OCR concurrents (deux pages, ou OCR image + PDF) pouvaient remplacer le callback l'un de l'autre; la progression d'une page pouvait alors être annoncée dans la mauvaise vue. Les appels concurrents pouvaient aussi conserver plusieurs canvases et pages PDF en mémoire pendant que le worker traite un autre job.
- Ajout d'une file FIFO asynchrone `createSerialTaskQueue`. Elle sérialise les tâches qui utilisent le worker et continue après l'échec d'une tâche.
- `ocrPage`, `ocrImage` et l'initialisation Tesseract de `prepareOfflineOCR` passent maintenant par une seule file. Le callback de progression est installé pour la tâche active et réinitialisé dans `finally`; le rendu, la reconnaissance et le nettoyage du canvas/page sont exécutés dans le même travail sérialisé.
- Deux tests vérifient l'ordre FIFO, l'absence de chevauchement, la récupération après rejet et le refus d'une tâche invalide.
- Aucun PDF source, scan, texte OCR, correction manuelle ou index documentaire n'a été modifié. Aucun déploiement, merge, signature ou publication.


## Cycle 67 — visibilité de l'attente OCR et isolation des callbacks (2 décembre 2026)

- Audit du head `f601c533` et des runs 600 : le worker partagé était correctement sérialisé, mais une deuxième demande OCR restait silencieuse jusqu'à l'acquisition du worker. L'utilisateur pouvait voir le traitement marqué occupé sans savoir qu'il attendait une tâche précédente.
- La file FIFO accepte désormais des hooks `onQueued` et `onStart`, calcule la position au moment de la mise en file et protège la file contre les exceptions de ces callbacks.
- `runOcrTask` annonce immédiatement « En attente du moteur OCR (position N)… » pour les tâches effectivement en attente. Les callbacks de progression UI sont isolés : une erreur d'affichage ne doit pas interrompre la reconnaissance ou la sauvegarde.
- Deux tests de régression couvrent l'annonce de la position, l'ordre d'exécution et la résistance aux exceptions des callbacks.
- Audit recalculé sur `data/ocr-index.json` : 187 entrées de page, dont 184 avec texte non vide (Bourdah 85/87, Idrīsiyya 65/66, Barhout 34/34). Les 3 pages sans texte exploitable restent Bourdah 78/87 et Idrīsiyya 66. La présence de texte ne vaut pas validation humaine; les transcriptions incertaines restent signalées.
- Aucun scan, PDF source, texte OCR, correction manuelle ou donnée du corpus n'a été modifié. Aucun merge, déploiement Production, signature ou publication Release.

- Validation corrective : le premier run du Cycle 67 a détecté une ligne d'import de test mal reconstruite (le contrôle syntaxique passait, ESLint signalait une chaîne non terminée). Les imports du fichier `tests/pdf-page-concurrency.test.js` ont été reconstruits explicitement dans le commit `0880b3fe`; une nouvelle CI valide le head corrigé.


## Cycle 68 — transition de progression OCR (2 décembre 2026)
- `runOcrTask` utilise maintenant le hook `onStart` de la file FIFO : lorsqu'une demande quitte l'attente, l'interface remplace immédiatement « En attente… » par un état de démarrage explicite, avant les événements du logger Tesseract.
- La progression reste isolée par tâche et les callbacks d'interface restent non bloquants. Aucun texte, scan, PDF source ou correction manuelle n'est modifié.
- Un test de régression vérifie la séquence `queued → start → task` et les positions 1/2, avec une première tâche retenue par une promesse contrôlée.
- Validation attendue sur le head final : `npm run check`, `npm run lint`, `npm run typecheck` et `npm test`; le build Android Debug est déclenché par le workflow push séparé.


## Cycle 69 — callbacks de progression non bloquants (2 décembre 2026)
- Audit du head réel `9c831c7bfbc33290f385b1008b7d64dd2629168d` : la file OCR et le workflow de validation étaient présents; la CI PR 612 a validé Quality et OCR, tandis que le job Android était volontairement ignoré sur l'événement Pull Request.
- Défaut corrigé : plusieurs appels directs à `onProgress` dans l'extraction PDF, l'import, le préchargement offline et les traitements OCR pouvaient lever une exception si l'écran était démonté ou si un callback UI échouait. Cela pouvait interrompre une opération après la sauvegarde d'un checkpoint.
- Ajout de `notifyProgressSafely`, qui isole les exceptions synchrones et consomme les rejets des callbacks asynchrones. Tous les événements de progression du lecteur passent maintenant par ce helper.
- Tests ajoutés : callback synchrone défaillant, callback asynchrone rejeté, poursuite de la tâche, et garde statique contre les appels directs non protégés.
- Aucun PDF source, texte OCR, correction manuelle, scan ou donnée du corpus n'est modifié.
- Validation attendue sur le nouveau head : check, lint, typecheck, tests, OCR CI et build Android Debug du workflow push séparé.


### Cycle 69 — correction de la garde de régression
- Le premier run PR 614 a détecté un test structurel devenu obsolète : `pdf-import-resume.test.js` recherchait encore l'ancien appel direct `onProgress({` alors que le lecteur utilise désormais `reportOcrProgress`. Le code de production passait check, lint et typecheck; 164/165 tests passaient.
- Le test a été mis à jour pour vérifier que le checkpoint IndexedDB précède le nouveau notifier sûr, sans réintroduire les callbacks directs.
- Le JSDoc du helper de file FIFO a été replacé devant sa fonction après l'ajout du helper de notification.
- Relancer les validations sur le nouveau head; ne pas considérer le run 614 comme réussi.


## Cycle 70 — positions dynamiques de la file OCR (2 décembre 2026)
- Audit du head `b0abe09a8f4b50340de3c3a055fc464903cdb144` et vérification du run Android Push 46804568056 : le build Debug avait bien réussi; l'artifact APK a été téléchargé et son checksum interne vérifié.
- Défaut UX identifié : les positions de file étaient calculées uniquement à l'enqueue. Une tâche affichée « position 3 » restait à cette valeur après le démarrage de la tâche précédente, même lorsqu'elle était devenue position 2.
- `createSerialTaskQueue` utilise désormais une liste explicite de tâches en attente; `onStart` annonce la position active 1 et `onPositionChange` actualise les tâches restantes après chaque démarrage.
- `runOcrTask` relaie les changements de position vers l'interface sans toucher au worker Tesseract partagé.
- Les hooks de cycle de vie sont protégés contre les exceptions synchrones et les rejets asynchrones via `notifyProgressSafely`.
- Tests ajoutés : positions 2→1 et 3→2 pendant la progression FIFO, position active exacte, callbacks asynchrones rejetés, et poursuite après erreur.
- Aucun texte OCR, PDF source, scan ou correction manuelle n'est modifié.
- Les changements restent sur `dev/pdf-text-reader`; PR #1 reste Draft/non fusionnée; `main` et Production sont intactes.

### Cycle 70 — correction du test de transition
- Le premier run 618 a révélé une attente de test héritée de l'ancienne file Promise : le premier `onStart` est maintenant synchrone au moment où la file prend la tâche, donc il précède l'événement `onQueued` de la deuxième demande. Le comportement FIFO est correct; seul l'ordre attendu du test était obsolète.
- Le test `shared OCR task queue reports the queued position and then the actual start transition` vérifie maintenant l'ordre réel et la position active 1 (au lieu de conserver la position d'attente 2).
- Check, lint et typecheck avaient déjà passé; relancer les tests complets et OCR sur le head correctif.


## Cycle 71 — isolation des opérations asynchrones par document/page (2 décembre 2026)

- Audit du head `2acbf81d` : les traitements OCR du corpus et des PDFs lisaient l'état global du livre/document et de la page après `await import()`. Si l'utilisateur naviguait pendant le chargement du module ou la reconnaissance, un résultat OCR ou un enregistrement d'échec pouvait être associé à la nouvelle page affichée au lieu de la page source.
- Correction : chaque opération capture l'identifiant du livre/document et le numéro de page avant tout `await`; les écritures IndexedDB utilisent exclusivement cette cible immuable. L'interface n'est mise à jour que si le document affiché correspond encore à la cible.
- L'OCR batch utilise un instantané des métadonnées de pages pour planifier les cibles, tandis que les résultats continuent d'être fusionnés atomiquement avec les dernières valeurs IndexedDB.
- Les corrections manuelles, la restauration du texte source, la recherche et le rendu du canvas PDF ignorent également les résultats asynchrones périmés après navigation.
- Cinq tests de régression couvrent OCR corpus, OCR PDF unitaire/batch, correction/restauration, recherche et rendu.
- Aucun texte OCR, PDF source, scan ou correction existante n'a été modifié; aucune fusion, déploiement Production ou Release n'est effectué.

- Le premier run Quality a révélé un test d'accessibilité batch qui attendait encore l'accès direct à `state.pdfDocMeta.pages`; il vérifie maintenant le snapshot stable `initialPages` et les écritures ciblées. Le code passe check/lint/typecheck; les tests complets sont relancés sur le commit correctif.


## Cycle 72 — garde de pagination pour imports PDF mobiles (2 décembre 2026)
- L'audit du lecteur a confirmé que la limite de taille (32 Mio) et la réserve de stockage existaient, mais qu'aucune borne explicite ne protégeait l'allocation des métadonnées pour un PDF ayant un nombre pathologique de pages.
- Ajout de `MAX_PDF_PAGE_COUNT = 500` et `validatePdfPageCount`. La borne est contrôlée après l'ouverture PDF.js et avant la création du tableau de pages, aussi bien à l'import initial qu'à la reprise.
- Un document au-delà de 500 pages est marqué `unsupported` (et non `interrupted`), son fichier original reste conservé dans IndexedDB, et l'interface explique qu'il faut le découper. Aucun bouton de reprise en boucle n'est proposé.
- Le PDF technique de 216 pages et les trois ouvrages (87, 66 et 34 pages) restent sous la limite. Aucun texte, OCR, correction ou PDF source n'a été modifié.
- Trois tests couvrent 216/500/501 pages, les compteurs invalides, l'application de la garde aux deux chemins import/reprise et l'absence de reprise infinie pour un document rejeté.
- `main`, Production, Preview et Release ne sont pas modifiés.

- Le premier run Quality a montré trois tests structurels encore attachés à l'ancien littéral `importStatus: 'interrupted'`. Ils vérifient maintenant le nouvel état conditionnel `unsupported`/`interrupted`; aucune régression fonctionnelle n'a été détectée dans les autres 172 tests.


## Cycle 73 — validation légère de la signature PDF avant stockage (2 décembre 2026)

- L'audit du head `70c08216` a confirmé les gardes de taille (32 Mio), quota local et nombre de pages (500), mais l'import persistait les octets d'un fichier portant simplement l'extension `.pdf` avant que PDF.js ne puisse rejeter un fichier non-PDF.
- Ajout de `hasPdfMagicHeader`, qui vérifie la signature ASCII `%PDF-` dans les 1 024 premiers octets et accepte un préambule court toléré par certains lecteurs. Le contrôle ne modifie ni ne parse le document.
- L'import lit d'abord uniquement le préfixe via `File.slice(0, 1024)`, puis alloue le fichier complet seulement si la signature est présente. Les environnements sans `slice` utilisent le buffer déjà lu pour éviter une seconde lecture.
- Les fichiers invalides reçoivent l'erreur explicite `invalid-pdf-header` avant toute écriture IndexedDB; l'interface les classe comme non pris en charge. Les vrais PDF restent traités par PDF.js, qui demeure l'autorité finale de parsing.
- Tests ajoutés pour signature à l'octet 0 et à l'offset 512, ArrayBuffer/DataView, fichiers tronqués/non-PDF, signature hors fenêtre et ordre signature → allocation complète → persistance.
- Aucun PDF original, OCR, correction manuelle ou contenu religieux/technique n'est modifié. Main, Production et Release restent protégées.


## Cycle 80 — accès direct d'une zone OCR à sa transcription (2 décembre 2026)

- Les zones OCR incertaines du PDF original sont maintenant des boutons accessibles au clavier et au toucher, et non de simples éléments décoratifs.
- Toucher une zone ouvre le mode texte, renseigne la recherche avec le token OCR exact et lance la recherche dans le document.
- La première occurrence exacte du token est mise en évidence dans la transcription lorsque le texte source contient ce token. La comparaison est littérale (casse, signes et diacritiques conservés); aucune normalisation, correction ou réécriture n'est appliquée au texte affiché.
- La recherche documentaire existante peut normaliser les termes uniquement pour retrouver des pages; cette normalisation ne modifie jamais le texte source ni la mise en évidence littérale.
- Les géométries restent attachées à la page OCR originale. Les corrections manuelles ne sont pas utilisées pour projeter les boîtes de la source OCR; le panneau de sélection n'apparaît pas comme une validation du mot.
- Le décompte erroné de 70 pages dans l'inventaire initial du Kashkūl est corrigé : `assets/technique.pdf` contient 216 pages. Le nombre 70 est conservé uniquement comme constat historique erroné, explicitement supersédé.
- Tests ajoutés pour la recherche littérale arabe/latin, l'absence de normalisation, l'accessibilité des zones, le comportement tactile/clavier et la mise en évidence textuelle.
- Aucun PDF source, scan, index OCR, transcription religieuse ou correction manuelle n'est modifié.
- Aucun merge, déploiement Production, Preview ou Release APK n'est effectué.


## Cycle 105 — modèles OCR embarqués pour la première utilisation hors connexion (4 décembre 2026)
- L'audit du head cycle104 a confirmé que PDF.js/Tesseract runtime sont copiés localement, mais que `TESSERACT_LANG` pointait encore vers `https://tessdata.projectnaptha.com/4.0.0`. Une première reconnaissance après installation dépendait donc encore du réseau pour obtenir `ara` et `fra`.
- `scripts/prepare-web-assets.js` télécharge maintenant les deux fichiers compressés vers `vendor/tessdata/`, valide le magic gzip et une taille minimale, écrit d'abord un fichier temporaire puis le renomme atomiquement. Les fichiers déjà présents et valides ne sont pas retéléchargés.
- `pdf-reader.js` pointe désormais `langPath` vers `./vendor/tessdata`. Le service worker passe au cache shell `miftah-reader-1.2.4` et inclut les deux modèles dans les ressources optionnelles. Les workflows Android et Reader CI échouent explicitement si l'un des modèles manque dans `www/vendor/tessdata`.
- Tests de packaging étendus pour les chemins locaux, les deux modèles et la validation gzip.
- Limites de validation de ce cycle : GitHub Actions n'a pas encore retourné d'exécution associée aux derniers commits; la taille finale de l'APK, l'initialisation réelle Tesseract/WebAssembly et un test avion sur appareil restent à confirmer. Le téléchargement des modèles nécessite un accès réseau pendant la préparation de build ou la première préparation PWA; les modèles sont ensuite embarqués dans l'application.
- Aucun texte OCR existant ni document source n'a été modifié. Aucun merge vers `main`, aucune publication Production et aucune Release signée.
