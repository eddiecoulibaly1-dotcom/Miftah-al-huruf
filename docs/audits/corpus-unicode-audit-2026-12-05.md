# Contrôle du corpus et correctif Unicode — 2026-12-05

## Mesure reproductible de l'index

Lecture directe de `data/ocr-index.json` et `data/transcription-progress.json` sur la branche de travail.

| Ouvrage | Entrées d'index | Candidats arabes RTL | Entrées turques / couche PDF | Textes vides |
|---|---:|---:|---:|---:|
| Al-Burda + Al-Mudariyya + Al-Muhammadiyya | 87 | 85 | 0 | 2 |
| Sirr Idrissiya | 66 | 65 | 0 | 1 |
| Samsam Barhout / Celcelutiya | 34 | 0 | 34 | 0 |
| **Total** | **187** | **150** | **34** | **3** |

La classification est basée sur les champs de l'index (`language`, `direction`, `extraction`) et la présence effective de caractères arabes. Elle mesure des candidats indexés, pas une vérification de fidélité.

## Défaut corrigé

Dans `app.js`, le prédicat de détection arabe contenait un échappement double (`/[\\\\u0600-\\\\u06FF]/u`) : il cherchait des caractères littéraux de type « \\u… » au lieu de la plage Unicode arabe. Il a été remplacé par le véritable intervalle Unicode (`/[\\u0600-\\u06FF]/u`).

Le test `tests/barhout-language-separation.test.js` vérifie désormais explicitement qu'un caractère arabe est reconnu et qu'une lettre latine ne l'est pas, tout en maintenant les 33 pages de couche PDF turque séparées de la transcription arabe.

## Validation documentaire

- Pages visuellement certifiées dans le registre : 0.
- Les 85 candidats arabes de Bourda et les 65 candidats arabes d'Idrissiya restent à collationner image par image.
- Barhout : 33 pages de texte turc extrait + une couverture latine ; aucune transcription arabe du corps n'est actuellement indexée.
- Trois pages ont une entrée sans texte (2 Bourda, 1 Idrissiya).
- Sirr Idrissiya page 5 reste non validée ; scan connu 448 × 672 px, insuffisant pour garantir les signes fins.

## CI

Aucun workflow GitHub n'a été retourné pour le commit final via les événements `push` ou `pull_request` au moment du contrôle. Le test ajouté n'est donc pas déclaré exécuté. Aucun APK ni Preview n'est confirmé.

Aucune fusion, aucun changement sur `main`, aucun déploiement Production.
