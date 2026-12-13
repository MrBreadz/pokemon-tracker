# PokéTracker — Brief de reconstruction complète (v3 du brief)

> Fichier lu automatiquement par Claude Code à chaque session. Rédigé le 1er décembre 2026.
> **Objectif : repartir de zéro, avec une stack technique entièrement nouvelle**, en conservant les besoins de Clément et en récupérant toutes ses données existantes.

## 1. Le projet

Webapp personnelle de Clément pour suivre sa collection Pokémon TCG : produits scellés et cartes gradées, avec valeur d'achat, valeur marché, plus-value et suivi des items destinés à la revente.

- **Utilisateur** : Clément, designer / motion designer, francophone, **pas développeur**. Usage perso sur desktop et mobile.
- **Interface et échanges** : en français.
- **Ancienne version** : la v2.8 (vanilla JS + Firebase Realtime Database, sur GitHub Pages), gelée sur la branche `archive-v2.8`. Elle sert **uniquement** de référence fonctionnelle et de source pour récupérer les données. **Ne pas réutiliser son code ni son architecture.**

## 2. La demande en une phrase

Une webapp moderne qui **sauvegarde tout en ligne, en permanence et automatiquement**, accessible depuis n'importe quel appareil, avec un **vrai dashboard de métriques**.

**Direction visuelle : pas encore définie.** Clément fournira lui-même des exemples de référence au moment de travailler le design. D'ici là, ne pas imposer de style (pas de thème Pokémon, pas de palette arrêtée) : une interface sobre et propre suffit pendant la construction fonctionnelle.

## 3. Exigences de la nouvelle stack

Claude Code choisit et **propose** la stack (voir section 9), mais elle doit respecter :

1. **Tout est en ligne, tout le temps** : chaque modification est enregistrée automatiquement dans le cloud, sans bouton « sauvegarder ». Aucune donnée ne doit dépendre du seul navigateur (l'ancienne version gardait une partie des données uniquement en local : c'est exactement ce qu'il faut éviter).
2. **Les images aussi** : photos de produits et de cartes stockées dans un vrai stockage de fichiers en ligne, pas en base64 dans la base de données.
3. **Synchro multi-appareils** : une modification sur le téléphone apparaît sur l'ordinateur sans recharger.
4. **Résistance aux coupures** : si la connexion tombe, l'app continue de fonctionner et resynchronise ensuite (mode hors ligne).
5. **Sécurité** : connexion de Clément (Google de préférence) ; seul son compte peut lire et écrire. L'ancienne base était probablement ouverte à tous : ne pas reproduire ça.
6. **Historique et sauvegardes** : conserver un historique des valeurs (pour les courbes d'évolution) et prévoir une sauvegarde / un export complet facile.
7. **Coût nul ou quasi nul**, offres gratuites suffisantes pour un usage perso.
8. **Zéro maintenance pour Clément** : le déploiement se fait tout seul à chaque `git push`. Il ne doit jamais avoir à lancer de commande de build ou gérer un serveur.
9. **Rapide**, y compris avec plusieurs centaines d'items et d'images.

## 4. Fonctionnalités attendues

### Dashboard (métriques)
- Valeur investie totale, valeur marché totale, plus-value latente (€ et %)
- Nombre d'items scellés et de cartes gradées
- **KPIs revente** : items à vendre, valeur marché revente (avec le capital investi), bénéfice potentiel
- Graphiques : évolution de la valeur investie et de la valeur marché dans le temps, valeur par langue, par catégorie, répartition par gradeur, Top 8 des items les plus chers
- Derniers ajouts
- Le dashboard doit être lisible d'un coup d'œil

### Scellés
- Liste avec recherche, filtres (type, langue), tri par colonne
- Vues : tableau, grille, grandes vignettes
- Stats en haut qui suivent les filtres actifs + bloc KPIs revente
- Stock ajustable avec −/+ directement dans la liste
- Ajout / édition : image (upload ou URL), nom, type, langue, prix d'achat unitaire, prix marché, quantité, notes
- Case « Marquer pour revente » + quantité à vendre (−/+, plafonnée au stock)
- Édition rapide du prix marché

### Cartes gradées
- Mêmes principes que les scellés : stats, filtres (gradeur, note, langue), tri, vues
- Ajout / édition : photo (n° de certification visible), nom, note, gradeur, langue, n° de certification, prix d'achat, prix marché, notes

### Global
- Thème clair / sombre
- Import et export Excel (import avec aperçu et avertissement avant d'écraser)
- Indicateur de synchro visible (« enregistré », « hors ligne », etc.)
- Responsive mobile soigné

### Hors périmètre pour l'instant
- **Vitrine** : en standby, prévue dans un second temps. Ce sera une page pour admirer les plus belles pièces (plein écran, visionneuse d'images, favoris). Ne pas la construire maintenant, et garder l'architecture ouverte pour l'ajouter plus tard. **Décision du 01/12/2026 : elle repartira de zéro, ses anciennes données ne sont pas migrées.**
- **Supprimés** : les anciennes pages « Chase items » et « Liens rapides » ne sont pas reprises.
- Le monitoring en direct des prix des displays japonais (puis FR) est un **projet séparé** (`pokemon-monitor`). Prévoir l'architecture pour pouvoir y brancher plus tard une source de prix marché, sans le construire maintenant.

## 5. Données existantes à migrer (obligatoire, sans perte)

### Sources
1. **Firebase Realtime Database** de l'ancienne version
   - URL : `https://pokemon-tracker-f4f67-default-rtdb.europe-west1.firebasedatabase.app` (config dans `assets/js/firebase.js` de `archive-v2.8`)
   - Chemin `collection` → `{ sealed: [], graded: [], chase: [], lastUpdated }`
2. **`sauvegarde-navigateur.json`** à la racine du repo (export du localStorage de Clément) : contient `pkm_gallery_items` (Vitrine), `pkm_favs` (favoris de la Vitrine), `pkm_links_v1` (liens rapides), `pkm_theme`
3. Export Excel de l'app et export JSON Firebase faits par Clément, en filet de sécurité

### Ancien format (à lire pour la migration, pas forcément à reproduire)

**Scellé**
```js
{ id: 's1', nom: 'ETB EV10', type: 'ETB', langue: 'FR',
  prixAchat: 95, stock: 2, prixMarche: null, image: null,
  dateAjout: '2024-01-01', notes: '', invest: false, qteRevente: 0 }
```
- `type` : ETB, Display, Booster, Coffret, Coffret Ultra Premium, Bundle, Tinbox, Pokebox, Duo pack, Tri pack, Produit dérivé
- `langue` : FR, JAP, EN, CHI, KOR
- `prixAchat` est **unitaire** ; `invest` / `qteRevente` peuvent être absents sur les anciens items
- `image` : URL ou data URL base64 (à extraire vers le stockage de fichiers)

**Carte gradée**
```js
{ id: 'g1', nom: 'Radiant Venusaur - Pokemon GO 004/071', note: '9',
  gradeur: 'CGC', langue: 'JAP', prixAchat: 20, prixMarche: null,
  photo: null, dateAjout: '2024-01-01', notes: '', numero: '' }
```
- `note` est une chaîne : '10', '9.5', '9', '8.5', '8', '7' ou 'En cours'

### Règles de migration
- **À migrer dans l'app** : `sealed` et `graded`.
- ~~À conserver sans les afficher : `pkm_gallery_items` et `pkm_favs`~~ → **abandonné le 01/12/2026** : la Vitrine repartira de zéro (et `sauvegarde-navigateur.json` n'a pas été retrouvé).
- **Non repris** : `chase`, `pkm_links_v1`, `pkm_gallery_items`, `pkm_favs`, `pkm_showcase_v2`.
- **Images** : les images externes des scellés (liens vers des sites marchands) et les photos base64 des gradées sont **copiées dans Firebase Storage**. Ils ne sont pas importés dans l'app, mais restent présents dans les fichiers de sauvegarde.
- Écrire un **script de migration** reproductible, le lancer d'abord à blanc, et montrer à Clément le décompte (nombre d'items, valeur totale) avant / après pour qu'il valide.
- **Ne jamais modifier ni supprimer** l'ancienne base Firebase. Elle reste en lecture seule tant que Clément n'a pas validé la nouvelle version.

## 6. Règles de calcul validées

- Valeur achat d'un scellé = `prixAchat × stock`
- Un prix marché absent n'est **jamais** affiché comme 0 € ; s'il manque des prix, afficher « Prix marché manquants »
- Items à vendre = Σ quantités à vendre des scellés marqués pour revente
- Capital revente = Σ `prixAchat × qteRevente`
- Valeur marché revente = Σ `(prixMarche ou, à défaut, prixAchat) × qteRevente`
- Bénéfice potentiel = valeur marché revente − capital ; % = bénéfice / capital
- Les KPIs revente portent sur toute la collection, pas sur la vue filtrée
- **Affichage des KPIs : montant en euros en grand, pourcentage en petit en dessous** (jamais l'inverse)

## 7. Leçons tirées de l'historique

1. **Trois refontes graphiques ont été rejetées** (style shadcn, style dashboard « Signalry » avec nav en haut, style « Mintlify »), et Clément est revenu à l'ancienne. Cause : chaque refonte était livrée d'un bloc, sans validation visuelle intermédiaire.
   → Quand Clément fournira ses exemples, **proposer 2 ou 3 pistes visuelles (maquettes) basées sur ces exemples avant de coder l'interface**, faire valider sur **une seule page** (le dashboard), puis généraliser et ajuster par petites touches à partir de ses screenshots.
2. Bugs déjà rencontrés dans l'ancienne version : fonction appelée mais jamais définie, élément jamais affiché car mal placé, caractère Unicode `＋` à la place de `+`, double calcul à chaque rendu, notification intrusive à chaque chargement, même bloc d'info affiché deux fois.
   → **Tester réellement chaque page dans un navigateur** avant de déclarer une tâche terminée.
3. Clément est designer : la qualité visuelle et les détails (marges, alignements, hiérarchie) comptent autant que le fonctionnel.

## 8. Façon de travailler avec Clément

- **Poser des questions avant chaque chantier important**, en proposant des choix (il préfère choisir parmi des options).
- Le **guider pas à pas** pour toute manipulation de son côté (création de compte, GitHub, console, navigateur), avec des termes simples.
- **Numéroter chaque version** de façon incrémentale (3.0, 3.1, 3.2…) dans les commits et dans un `CHANGELOG.md`.
- Petites livraisons testables plutôt qu'une grosse livraison d'un coup.
- Clément signale les problèmes par **screenshots annotés**.
- En fin de tâche : quelques lignes sur ce qui a changé et quoi tester.

## 9. Première session : marche à suivre

1. Lire ce fichier, puis parcourir `archive-v2.8` pour comprendre les fonctionnalités et les données (sans reprendre le code).
2. Résumer à Clément ce qui est compris et signaler toute incohérence.
3. **Proposer 2 ou 3 options de stack** (par exemple Firebase Firestore + Storage + Auth, ou Supabase, avec un framework front moderne), avec pour chacune : avantages, limites, coût, ce que Clément aura à faire lui-même. Donner une recommandation.
4. Une fois la stack choisie, proposer un **plan en étapes**, par exemple :
   1. Mise en place du projet, connexion, déploiement automatique
   2. Modèle de données + migration des données existantes, validée par Clément
   3. Pages Scellés et Gradées (fonctionnel, design sobre)
   4. Dashboard et métriques
   5. Design : à partir des exemples fournis par Clément, pistes visuelles → validation sur le dashboard → généralisation
   6. Plus tard : Vitrine
5. **Attendre l'accord de Clément avant d'écrire du code.**

## 10. Décisions prises (journal)

**01/12/2026 — session 1**
- **Stack retenue : option A**, Firebase complet sur le projet existant `pokemon-tracker-f4f67` (l'ancienne Realtime Database reste intacte à côté).
  - Front : React + TypeScript + Vite + Tailwind CSS v4, react-router.
  - Données : Cloud Firestore (région Europe, `europe-west1`), cache local persistant (hors ligne).
  - Images : Cloud Storage for Firebase, bucket en **`us-central1`** (seule région couverte par le quota gratuit de 5 Go).
  - Connexion : Google. Accès limité à l'UID de Clément par les règles `firestore.rules` / `storage.rules` (collées dans la console Firebase ; garder les fichiers du repo comme référence).
  - Offre **Blaze** activée par Clément avec une alerte budget à 1 €.
  - Hébergement : GitHub Pages, déployé par GitHub Actions (`.github/workflows/deploy.yml`) à chaque push sur `main`. (L'ancienne v2.8 était publiée sous `/v2/` : retirée le 03/12/2026.)
- **Modèle de données** : une fiche Firestore par item sous `users/{uid}/…` (jamais de réécriture globale de la collection). Prix marché avec date et source, pour brancher `pokemon-monitor` plus tard. Instantané quotidien des valeurs pour les courbes.
- **Le repo est public** : ne jamais y committer de données personnelles (export JSON, Excel, images, pack de migration). Le dossier `migration/` est ignoré par git.
- **Constats sur les données (export du 01/12/2026)** : 71 scellés (181 unités, 6 140,10 € investis), 22 gradées (1 818 €). Le vrai historique des valeurs n'existait pas (l'ancienne courbe était reconstituée depuis `dateAjout`, toutes en oct.–nov. 2026) : l'historique démarre avec la migration. L'ancien export Excel comptait un prix marché manquant au prix d'achat (à ne pas reproduire). À nettoyer : note vide sur « Voltali Holo Holon Tower Research », champs manquants sur « PEZ ».

### Plan des versions
- 3.0 Socle : connexion, sécurité, synchro, déploiement auto ✅
- 3.1 Modèle de données + migration ✅ (migration réelle faite par Clément le 01/12/2026)
- 3.2 Scellés ✅ (choix de Clément : vue tableau par défaut, formulaire en panneau latéral, prix marché modifiable au clic)
- 3.3 Cartes gradées ✅ (ajout du champ `vedette` pour le slider du dashboard)
- 3.4 Dashboard + historique quotidien ✅ (nouveau style appliqué à toute l'app via les tokens CSS ; relevés dans `users/{uid}/history/{AAAA-MM-JJ}`)
- 3.5 Survols visibles, Scellés/Gradées dans le nouveau style, vue Stockage (WIP) ✅
- 3.6 Import/export Excel (import en mode **fusion** : mise à jour des fiches reconnues + ajout des nouvelles, rien n'est supprimé ; aperçu avant validation), sauvegarde complète (.zip) ✅ — photos dans le zip : CORS du bucket à régler une fois (`storage.cors.json`, commande `gsutil cors set` dans Cloud Shell)
- 3.7 Mode sombre (« nuit bleutée », automatique + bouton, choix enregistré dans `users/{uid}.theme`), finitions mobile ✅
- 3.7.1 Retours mobile/dashboard, filtre 1 an, historique de démonstration (`demo: true` dans `history`, généré depuis Réglages, supprimable), favicon ✅
- 3.7.2 Axe des montants sur la courbe, Top 10 numéroté ✅
- 3.7.3 Nouvelle icône (sprite pixel art fourni par Clément : `public/favicon.svg`, `favicon-48.png`, `apple-touch-icon.png`) ✅
- 3.8 Studio photo 3D (WIP, `src/pages/studio/`) : three.js + @react-three/fiber/drei, rendu final `three-gpu-pathtracer` **0.0.28** (dernière version WebGL ; les suivantes exigent WebGPU). Export PNG seulement, rien n'est stocké. Les photos Firebase ne sont lisibles par la 3D qu'après le réglage CORS du bucket. Rendu final non testable sur la machine cloud (pas de carte graphique) → testé par Clément.
- 3.8.1 Studio : caméra bloquée devant le fond, environnement d'éclairage unique (frames=Infinity, plus de remontage), relance après perte du contexte WebGL ✅
- 3.9 Studio option A : HDRI Poly Haven (`public/studio/hdri`), matières (`public/studio/tex`), objets glb compressés meshopt (`public/studio/models`, crédits dans `CREDITS.txt`), ombres douces (SoftShadows + lumière principale), effets d'aperçu (N8AO, flou, tone mapping, vignette, grain via @react-three/postprocessing), décors Studio / Podiums / Coin cosy ✅
- 3.9.1 Studio : slab « photo » = plaque épaisse sans coque acrylique (évite le double boîtier), aperçu collant (colonne sur ordinateur, aperçu seul sur mobile) ✅
- 3.10 Studio « Mises en scène » (`MockupMode.tsx`, `MockupScene.tsx`, `PlateEditor.tsx`, `plate.ts`, `look.ts`) : plaques photo dans `users/{uid}/plates` (coins stockés en liste plate de 8 nombres, Firestore refuse les listes imbriquées) + image dans Storage `users/{uid}/plates/{id}/`. Caméra retrouvée par homographie sur le 1er emplacement (taille connue), items couchés et posés à la place des objets d'origine (×1,03 pour les recouvrir). Rendu sur canvas transparent par-dessus la photo ; export = composition 2D (raccord couleur/grain/flou sur les items seuls). Les photos d'exemple Instagram de Clément ne doivent jamais être committées (repo public) ✅
- 3.10.1 Dashboard : bloc « Valeur à la revente » (valeur marché revente en grand, bénéfice € · % en petit dessous) ✅
- 3.10.2 Studio : la perte de contexte WebGL volontaire de r3f au démontage du Canvas (`forceContextLoss`) n'est plus prise pour une panne (ref `alive`) ✅
- 3.10.3 Studio : bouton « Supprimer » visible à côté de « Modifier » pour la mise en scène sélectionnée ✅
- 3.11 Studio : masques de premier plan (`plate.masks`, points en liste plate, `feather` 0–1 → `featherPx`), remis par-dessus les items (SVG `mask` dans l'aperçu, `drawForeground` dans `look.ts` pour l'export) ; loupe ×3 (`Loupe.tsx`) dans l'éditeur et le recadrage. Choix de Clément : masques (pas de contour libre de l'item), adoucissement réglable, loupe au-dessus du doigt ✅
- Studio, choix de Clément (12/12/2026) : moteur **A puis B** (A = réalisme navigateur : HDRI, matières scannées, ombres douces, flou, débruitage ; B = path tracer WebGPU) ; décors prédéfinis **Podiums / socles** et **Coin cosy**.
- Plus tard : Vitrine (de zéro), prix `pokemon-monitor`

### Tests
- Émulateurs Firebase en local : `firebase emulators:start --project pokemon-tracker-f4f67 --only auth,firestore,storage`, puis `VITE_USE_EMULATORS=1 npm run dev`. En mode émulateur, `window.__testSignIn(email)` connecte sans la fenêtre Google (développement uniquement).

### Migration (3.1)
- Pack : `python3 -I scripts/build-migration-pack.py <export-rtdb.json> migration` → `migration/pack-migration-AAAA-MM-JJ.zip` (jamais committé). Les images externes sont téléchargées : l'environnement cloud « pokemon-tracker » autorise les 23 sites marchands concernés.
- Image non récupérable au 01/12/2026 : « Display EV 9 » (cardshunter.fr bloque les robots) → lien externe conservé (`image.externalUrl`).
- Images en Storage : `users/{uid}/{sealed|graded}/{id}/full.webp` et `thumb.webp` ; la fiche garde les URL de téléchargement.

### Design (3.6) — décisions du 02/12/2026
- Références fournies par Clément : « ShelfOps » (vue stockage), « Healthink » (dashboard avec grand visuel à gauche), « Users » (fond dégradé léger + transparence).
- Maquettes : https://claude.ai/artifact/2CYbLsCnCwqUHGDmFYRAjV (artboards `Dashboard` = version retenue, `Stockage`).
- **Retenu** : structure et menu en haut de la piste B (Inter, accent bleu #2f3ee8, cartes en verre blanc), **fond dégradé de la piste A** (pêche / lavande / menthe).
- Dashboard : à gauche, **slider automatique des cartes gradées** (inclinaison 3D légère, pause au survol, flèches, vignettes) ; Clément choisit les cartes mises en avant (« vedette ») ; à droite, stats graphiques : analyse (valeur, plus-value, revente), évolution, « les plus précieux », barres par catégorie, **camemberts creux langue et gradeurs** (le bloc « À compléter » est supprimé).
- **Mode sombre** demandé, à faire une fois la version claire finalisée.
- Scellés : nouvelle vue **« Stockage » (WIP)** en plus de Tableau / Grille / Vignettes : photo d'étagère générique (à fournir par Clément, Unsplash bloque le téléchargement automatique) avec des emplacements cliquables par catégorie ; infos de l'emplacement à droite, vignettes des produits avec leurs infos en dessous.

### Compte et accès — découverte du 03/12/2026
- L'UID autorisé (`bWh4ZxPVdkbknqjkTuFaraZ3yQh1`) est un **compte anonyme** créé le 15/10/2026 par l'ancienne app (v2.8, `signInAnonymously`) : même origine + même projet Firebase → la nouvelle app a hérité de la session. Toutes les données sont sous `users/bWh4…`.
- Solution (3.6.2) : **associer le compte Google de Clément à ce compte anonyme** (`linkWithPopup`) → même UID, rien à migrer, règles inchangées. Si le compte Google existe déjà comme utilisateur séparé (cas de la connexion sur téléphone le 03/12, UID `29vV…`, sans données), le supprimer d'abord dans la console Firebase (Authentication → Utilisateurs).
- Ne jamais proposer « Se déconnecter » tant que le compte est anonyme.
- 03/12/2026 : association Google faite par Clément, connexion OK sur ordinateur et téléphone. L'ancienne app `/v2/` est retirée du déploiement (3.6.3).
