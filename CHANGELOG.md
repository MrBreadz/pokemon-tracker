# Changelog

## 3.11 — Studio : premier plan détouré et loupe (13 décembre 2026)

- **Premier plan** dans l'éditeur de mise en scène : « + Détourer un élément de premier plan », puis clic tout autour de ce qui passe devant les items (câble, main, objet…), avec autant de points que voulu. Ces zones de la photo sont remises par-dessus les items, dans l'aperçu comme dans l'export.
- Chaque masque est un calque : nom modifiable, activer / désactiver (œil), supprimer, curseur **Adoucir** pour un bord net ou doux.
- Points : les petits ronds entre deux points en ajoutent un nouveau ; double-clic sur un point (ou « Retirer le point ») pour le retirer.
- **Loupe ×3** au-dessus du point qu'on déplace, avec une croix au centre : dans l'éditeur de scène (coins et points) et dans la fenêtre de recadrage des items.

## 3.10.3 — Studio : supprimer une mise en scène (13 décembre 2026)

- Bouton **Supprimer** à côté de « Modifier », au-dessus des vignettes des mises en scène : supprime la scène sélectionnée (avec confirmation) et sa photo de fond.

## 3.10.2 — Studio : aperçu qui ne s'interrompt plus (13 décembre 2026)

- Correction : en changeant de mise en scène (ou en cliquant « Relancer l'aperçu »), l'ancienne vue 3D libérait sa carte graphique et l'app prenait ça pour une panne : le message « L'aperçu 3D s'est interrompu » s'affichait à tort. Même correction dans le Studio 3D.
- Les images des items ne sont plus recalculées à chaque réglage enregistré (plus léger pour la carte graphique).

## 3.10.1 — Dashboard : bloc revente (13 décembre 2026)

- Le bloc « Revente » devient **« Valeur à la revente »** : en grand, la valeur marché totale des items marqués pour revente (prix d'achat à défaut de prix marché) ; en dessous, en petit, le bénéfice que tu en retires (€ et %). Le nombre d'items et le capital restent affichés.

## 3.10 — Studio : mises en scène sur photo (12 décembre 2026)

- Nouvel onglet **Mises en scène** dans le Studio (à côté de « Studio 3D ») : une vraie photo de décor, l'angle de vue de la photo, et on choisit seulement les items à poser dedans.
- **Créer une mise en scène** : choisir une photo, puis placer les 4 coins de chaque emplacement (1 à 3) sur un objet de la photo qui a la taille de l'item (slab, carte nue, booster). L'app retrouve l'angle et la distance de l'appareil photo à partir de ces coins, et les items 3D viennent se poser exactement à la place des objets d'origine (en les recouvrant).
- Items : depuis la collection (cartes gradées, boosters) ou photo importée, avec recadrage en perspective. Une carte nue se découpe dans la photo de son slab.
- **Raccord avec la photo** (enregistré avec la scène) : lumière, direction, exposition, saturation, chaleur, grain et flou, appliqués aux items seulement.
- Export PNG à la taille de la photo de fond, aperçu ou rendu final.
- Les photos de décor sont stockées dans ton espace privé (Firebase Storage), jamais dans le code public. L'export a besoin du réglage CORS du stockage (une seule fois).

## 3.9.1 — Studio : slab sans double boîtier, aperçu toujours visible (12 décembre 2026)

- Slab avec ta photo : plus de coque transparente ajoutée par-dessus (la photo montre déjà le boîtier). Le slab devient une plaque épaisse avec ta photo et un reflet brillant. Le mode « carte + étiquette » garde sa coque.
- L'aperçu reste visible pendant qu'on fait défiler les réglages : toute la colonne sur ordinateur, l'aperçu seul (plus compact) en haut de l'écran sur mobile.

## 3.9 — Studio : rendu plus réaliste et décors (12 décembre 2026)

- Aperçu bien plus photographique : vraies ambiances lumineuses photographiées à 360° (studio softbox, loft lumière du jour, studio chaud, studio néon, intérieur cosy), ombres douces portées, ombres de contact dans les recoins, flou d'arrière-plan visible directement dans l'aperçu, léger grain et vignettage d'objectif.
- Matières scannées : fond papier légèrement grainé, vrai velours, bois, plâtre, terrazzo, marbre.
- Nouveaux **décors** : **Studio** (fond courbe, comme avant), **Podiums** (socle sous le produit + formes autour, 5 palettes de couleurs, socle en plâtre, terrazzo ou marbre), **Coin cosy** (table en bois, mur enduit, plante, livres, vase et bougeoir, désactivables).
- Lumière : ambiance + intensité, direction, lumière principale (ombre portée), température, et lumières d'appoint (bandeau LED, contre-jour, latérale, néons).
- Les objets 3D, ambiances et matières viennent de Poly Haven (licence CC0, libres de droits).

## 3.8.1 — Studio : corrections (12 décembre 2026)

- La caméra ne peut plus passer derrière le fond (fond agrandi, rotation limitée à l'avant du produit).
- Plus d'écran noir figé en changeant les réglages : l'éclairage n'est plus recréé à chaque modification (cela saturait la carte graphique).
- Si la 3D s'interrompt malgré tout, un bouton « Relancer l'aperçu » la redémarre en gardant tes réglages.

## 3.8 — Studio photo 3D, en test (11 décembre 2026)

- Nouvel onglet **Studio** (marqué WIP) : un produit de la collection (ou tes propres photos) mis en scène en 3D.
- Boîtes aux dimensions du type de produit (ajustables), slabs (photo du slab ou carte + étiquette générée), boîtier acrylique aimanté en option, film plastique brillant.
- Photos par face (avant, côtés, dessus, arrière) avec recadrage en perspective par 4 coins ; sans photo, les côtés reprennent les bords de la face avant.
- Fond courbe de studio (couleurs, velours noir, couleur libre), 5 éclairages (boîte lumineuse, studio doux, contre-jour, dramatique, néon) avec intensité, direction, température et ambiance.
- Appareil photo : focale, ouverture (flou au rendu final), exposition, formats 3:4, 4:5, 1:1, 16:9.
- Rendu final par lancer de rayons (image quasi photographique qui s'affine en quelques secondes), export PNG 1600 ou 2400 px. La 3D n'est chargée qu'à l'ouverture de l'onglet.

## 3.7.3 — Nouvelle icône (11 décembre 2026)

- Favicon, icône de l'écran d'accueil iPhone et logo de l'en-tête remplacés par le sprite pixel art fourni par Clément (redessiné pixel par pixel, net à toutes les tailles).

## 3.7.2 — Axe des montants et Top 10 (3 décembre 2026)

- Courbe d'évolution : axe des montants à droite (graduations rondes, ex. 0 € · 5 k€ · 10 k€ · 15 k€) et lignes de grille alignées sur ces graduations ; s'adapte à la période choisie.
- « Les plus précieux » : Top 10 numéroté (au lieu du Top 5 / Top 8).
- 6 derniers ajouts pour garder le bas du dashboard aligné.

## 3.7.1 — Retours de Clément (3 décembre 2026)

- Mobile : la barre d'onglets ne se décale plus quand la barre du navigateur se masque (elle remonte au-dessus de la zone de sécurité de l'iPhone au lieu de s'agrandir).
- Dashboard : bulle « Valeur marché » du carrousel plus opaque et plus floutée ; carrousel plus lent (7 s par carte) ; bas des deux colonnes aligné (4 derniers ajouts, colonnes étirées à la même hauteur).
- Courbe d'évolution : nouveau filtre **1 an** (1 M, 6 M, 1 an, Tout) ; l'infobulle affiche l'année.
- **Historique de démonstration** (Réglages) : un point par semaine depuis le 01/09/2024, qui rejoint les vraies valeurs ; signalé dans la courbe (« données de démonstration », « (démo) » dans l'infobulle), supprimable d'un clic, sans jamais toucher aux vrais relevés.
- Nouveau favicon (logo de l'app) et icône pour l'écran d'accueil de l'iPhone.

## 3.6.3 — Retrait de l'ancienne app (3 décembre 2026)

- Compte Google associé par Clément : la connexion fonctionne sur ordinateur et téléphone.
- L'ancienne app v2.8 n'est plus publiée sous `/v2/` (elle recréait des sessions anonymes). Son code reste sur la branche `archive-v2.8`.

## 3.6.2 — Association du compte Google (3 décembre 2026)

- Découverte : l'ancienne app (v2.8) se connectait en anonyme sur la même adresse ; la nouvelle app a repris cette session anonyme (créée le 15/10/2026) et la collection a été migrée sous son identifiant. Cet accès n'existait que dans le navigateur de l'ordinateur.
- Nouveau bandeau « Associe ton compte Google à ta collection » : associe Google au compte anonyme en gardant le même identifiant (données, photos et règles inchangées) ; la connexion Google fonctionne ensuite sur tous les appareils.
- Tant que le compte n'est pas associé, la déconnexion est désactivée (elle ferait perdre l'accès).
- Une session anonyme sans accès affiche désormais l'écran de connexion Google au lieu de « Accès refusé ».
- Message clair si le compte Google existe déjà séparément (à supprimer dans la console Firebase avant d'associer).

## 3.6.1 — Compte connecté plus visible (3 décembre 2026)

- Réglages → Compte : l'adresse e-mail connectée est affichée en grand (« Connecté avec … »).
- Écran « Accès refusé » remplacé par « Ce n'est pas le bon compte » : adresse connectée bien visible, bouton **Changer de compte** (rouvre le choix du compte Google), identifiant technique replié dans « Détails techniques ».

## 3.6 — Import / export Excel et sauvegarde complète (2 décembre 2026)

- Réglages → **Données** : trois outils.
- **Export Excel** : feuilles Scellés, Gradées et Résumé (en-têtes colorés, première ligne figée). Un prix marché manquant reste une cellule vide (jamais 0 ni le prix d'achat). Une colonne ID permet de réimporter sans ambiguïté.
- **Import Excel en mode fusion** (choix de Clément) : les lignes reconnues (colonne ID, sinon même nom + même type / gradeur) mettent à jour leur fiche, les nouvelles sont ajoutées, **rien n'est supprimé**, les photos sont conservées. Aperçu détaillé avant validation (à ajouter / à modifier avec l'ancienne et la nouvelle valeur / inchangés / lignes ignorées avec la raison) et avertissement avant d'écraser. Accepte aussi l'ancien export Excel de la v2.8. Réimporter le même fichier ne crée aucun doublon. La quantité à vendre reste plafonnée au stock.
- Sécurité : l'import attend que la collection soit chargée depuis le serveur avant d'analyser un fichier (sinon tout serait vu comme nouveau).
- **Sauvegarde complète (.zip)** : `collection.json` (scellés, gradées, historique des valeurs), dossier `photos/` et un LISEZ-MOI. Nécessite le réglage CORS du stockage (`storage.cors.json`) pour inclure les photos.
- Page Réglages remise au nouveau style.

## 3.5 — Survols, pages dans le nouveau style, vue Stockage (2 décembre 2026)

- Survols bien plus visibles partout : fond bleu clair (#e7e9fe) et liseré bleu au lieu du blanc sur blanc (lignes de tableau, cartes, listes du dashboard, menu, boutons −/+, prix, flèches du slider, vignettes, périodes de la courbe).
- Scellés et Gradées dans le nouveau style : champs et filtres en pastilles, sélecteur de vue en pastilles, tableau et cartes en verre, cartes qui se soulèvent au survol, bouton « Ajouter » en dégradé, filtre « À vendre » en pastille.
- Nouvelle vue **Stockage (WIP)** dans Scellés : étagère illustrée (provisoire, en attendant la photo de Clément), un emplacement par catégorie avec code, unités, valeur et pastille d'état (vert : OK, bleu : items à vendre, orange : prix manquant). Un clic sur un emplacement affiche ses infos à droite (fiches, unités, investi, valeur marché, plus-value, part de la valeur, produit le plus précieux) et les vignettes de ses produits en dessous (photo, stock, à vendre, langue, date, achat, marché, plus-value) ; un clic sur un produit ouvre sa fiche. Les filtres (langue, recherche…) s'appliquent à l'étagère.

## 3.4 — Dashboard et nouveau style (2 décembre 2026)

- Nouveau style validé sur maquette : menu en pastilles en haut (barre d'onglets flottante sur mobile), fond dégradé pêche / lavande / menthe, cartes en verre, police Inter (embarquée, fonctionne hors ligne), accent bleu.
- Dashboard :
  - slider automatique des cartes gradées « vedette » (★), ou des 6 plus chères si aucune n'est cochée ; pause au survol, flèches, lecture / pause, vignettes avec progression ; respecte le réglage « réduire les animations » ;
  - analyse : valeur marché (avec investi), plus-value latente (hors prix manquants), revente ;
  - courbe d'évolution valeur marché / investi (1 M, 6 M, tout) avec infobulle ;
  - les plus précieux (top 5 / top 8), valeur par catégorie, camemberts creux par langue et par gradeur, derniers ajouts ;
  - un clic sur un item ouvre directement sa fiche ; bouton « Ajouter un item » (scellé ou carte gradée).
- Relevé quotidien automatique des valeurs (`users/{uid}/history/AAAA-MM-JJ`), uniquement à partir de données confirmées par le serveur : c'est ce qui alimente la courbe.
- Montants ronds affichés sans décimales (« 11 813 € »).
- Scellés / Gradées : plus de chiffres à 0 € pendant le chargement.
- Mode sombre automatique désactivé en attendant le vrai mode sombre.

## 3.3 — Page Cartes gradées (2 décembre 2026)

- Liste des cartes gradées en direct et hors ligne, sur le même principe que les scellés.
- Trois vues : tableau (par défaut), grille, grandes vignettes (format « slab » vertical).
- Recherche (nom, n° de certification, notes), filtres gradeur / note / langue, tri par colonne. Tri des notes : 10 → 7, puis « En cours », puis non renseignée. Tri par défaut : valeur marché décroissante.
- Stats qui suivent les filtres : valeur investie, valeur marché (avec « Prix marché manquants »), plus-value latente, notes à compléter.
- Prix marché modifiable d'un clic, daté à chaque saisie.
- Panneau d'ajout / édition : photo (envoi ou URL), nom, note (ou « Non renseignée »), gradeur (liste + saisie libre), langue, n° de certification, prix, date d'ajout, notes. Enregistrement automatique, suppression avec confirmation.
- Nouvelle case « Mettre en avant sur le dashboard » (★) : choisit les cartes du futur slider du dashboard.

## 3.2 — Page Scellés (1er décembre 2026)

- Liste des scellés en direct (une modification sur un appareil apparaît sur les autres sans recharger), utilisable hors ligne.
- Trois vues : tableau (par défaut), grille, grandes vignettes. Le choix est retenu sur l'appareil.
- Recherche (sans tenir compte des accents), filtres type / langue / « À vendre », tri par colonne (prix inconnus toujours en bas).
- Stats qui suivent les filtres : valeur investie, valeur marché (avec « Prix marché manquants »), plus-value latente.
- KPIs revente sur toute la collection : items à vendre, capital investi, valeur marché revente, bénéfice potentiel (montant en grand, % en petit).
- Stock −/+ directement dans la liste ; la quantité à vendre est automatiquement plafonnée au stock.
- Prix marché modifiable d'un clic (Entrée valide, Échap annule, vide = inconnu) ; chaque saisie est datée.
- Panneau latéral d'ajout / édition : image (envoi ou URL), nom, type, langue, prix, stock, date d'ajout, revente, notes. En édition, enregistrement automatique. Suppression avec confirmation.
- Images envoyées depuis l'app : compressées en WebP (pleine taille + miniature) dans le stockage en ligne.

## 3.1 — Migration des données (1er décembre 2026)

- Modèle de données v3 : une fiche par item dans Firestore (`users/{uid}/sealed`, `users/{uid}/graded`), prix marché avec date et source.
- Images dans Firebase Storage (pleine taille 1200 px + miniature 400 px, format WebP).
- Script reproductible `scripts/build-migration-pack.py` : prépare un pack (données nettoyées + images) depuis l'export de l'ancienne base, avec totaux de contrôle.
- Page Réglages → Migration : essai à blanc (contrôles avant / après), migration avec barre de progression, relecture des totaux depuis la base en ligne.
- Relancer la migration ne crée pas de doublons (identifiants conservés) et demande une confirmation.

## 3.0 — Socle (1er décembre 2026)

Nouvelle version reconstruite de zéro (l'ancienne v2.8 est archivée sur la branche `archive-v2.8`).

- Nouvelle stack : React + TypeScript + Tailwind, Firebase (Firestore, Storage, connexion Google).
- Connexion avec Google : seul le compte de Clément a accès (règles de sécurité `firestore.rules` et `storage.rules`).
- Écran « Accès refusé » pour tout autre compte, avec l'identifiant du compte à copier.
- Cache local hors ligne : l'app continue de fonctionner sans réseau et resynchronise ensuite.
- Indicateur de synchro : « Enregistré », « Enregistrement… », « Hors ligne ».
- Navigation : Dashboard, Scellés, Gradées, Réglages (pages à venir en 3.2 → 3.4).
- Déploiement automatique sur GitHub Pages à chaque push sur `main`.
- L'ancienne version reste accessible sous `/v2/` jusqu'à validation de la migration.
