# Planning repas

Application web pour planifier les repas de la semaine (petit-déjeuner, midi,
soir) et en tirer la liste de courses. Elle est en HTML, CSS et JavaScript
natifs, sans dépendance ni étape de build, et hébergée sur GitHub Pages. Les
données sont synchronisées entre tes appareils via un **Gist GitHub privé**.

## Fonctionnalités

**Planning** (page principale)
- Grille d'une semaine : une ligne par jour, colonnes petit-déjeuner, midi et
  soir. Les en-têtes restent visibles au défilement et le jour courant est mis
  en évidence.
- **Fenêtre configurable** : jour et créneau de début et de fin, de 1 à 14
  repas (hors petit-déjeuner). Les créneaux hors fenêtre sont grisés et
  ignorés. Par défaut : vendredi soir → vendredi midi.
- **Navigation** entre la semaine courante et les semaines précédentes ou
  suivantes (combien : réglable). Les jours plus anciens sont purgés au
  démarrage.
- **Glisser-déposer** :
  - depuis la liste des plats : remplace le contenu du créneau ;
  - entre créneaux : déplacement si la cible est vide ou en repas libre,
    interversion si elle contient un plat.
- **Repas libre** : bouton « Libre » sur un créneau vide, note modifiable sur
  place. Le bouton 🛒 l'ajoute à la liste de courses, avec sa note.
- **Verrous** : un créneau peut être verrouillé (🔒). Il refuse alors les
  dépôts et n'est pas touché par « Vider la semaine ». « Tout déverrouiller »
  retire les verrous de la semaine affichée.
- **Créneaux dépassés** : assombris après une heure réglable (9 h, 14 h et
  21 h par défaut), mais toujours modifiables.
- **Couleurs** :
  - les plats placés au moins 2 fois dans la semaine partagent une couleur ;
  - un plat à portions multiples placé un nombre de fois incompatible (par
    exemple un plat « ×2 » placé une seule fois) est encadré en orange.
- **Fiche d'un plat** (👁 au survol) : créneaux, ingrédients triés, tableau
  nutritionnel, étapes. À côté de chaque quantité s'affiche le total pour les
  portions restantes, par exemple « (600 g pour les 3 portions restantes) ».
- **Liste des plats** à droite : filtres Tous / Petit-déjeuner / Midi / Soir,
  bouton « Nouveau », modification et suppression au survol. Un plat placé
  dans la semaine affichée est repéré par un liseré vert et un compteur.

**Catalogue** : 5 onglets, Ingrédients, Plats, Catégories, Magasins et Unités.
- **Ingrédients** :
  - unité, catégorie (« Autres » par défaut), magasin, équivalent en grammes ;
  - valeurs nutritionnelles pour une quantité de référence (100 g par défaut) ;
  - copie d'un ingrédient ;
  - liste des plats qui l'utilisent, avec modification des quantités.
- **Plats** :
  - créneaux possibles et nombre de portions minimum par préparation (2 = un
    plat préparé pour deux repas) ;
  - composition par glisser-déposer, avec boutons −/+ (pas de 0,5) ;
  - préparation avec bouton « Étape » et aperçu en direct ;
  - tableau nutritionnel en direct ;
  - copie d'un plat.
- **Magasins** : nom et couleur, qui sert de repère dans la liste de courses.
- **Unités** : regroupées par type. Un renommage met à jour toutes les
  références.
- Les suppressions d'un élément utilisé sont bloquées. Les doublons de nom
  sont refusés (sans tenir compte de la casse), sauf pour les plats.

**Liste de courses**
- Import d'une semaine du planning (par défaut la semaine suivante). Les
  quantités s'ajoutent aux articles non cochés du même ingrédient. Deux unités
  différentes ne sont jamais additionnées.
- Ajout manuel : seul le nom est obligatoire.
- **Favoris** pour les achats réguliers : un clic les ajoute à la liste.
- Articles groupés par magasin (avec sa couleur) puis par catégorie,
  « Autres » en dernier.
- Cases pour cocher un groupe ou toute la liste.
- Quantité, unité, catégorie et magasin sont modifiables sur place.
- Suppression d'un article ou de tous les articles cochés.

**Réglages** (roue dentée en haut à droite) :
- fenêtre du planning, avec le nombre de repas calculé en direct ;
- heures de dépassement des créneaux ;
- nombre de semaines consultables ;
- thème clair (Clair, Sauge, Menthe, Brume, Lavande, Pêche, Rose poudré), sombre ou automatique ;
- export d'une sauvegarde ;
- **import d'un fichier** (sauvegarde de ce site ou fichier de l'ancien site,
  converti automatiquement) ;
- déconnexion.

**Mobile** : consultation du planning (une carte par jour) et liste de
courses, que l'on peut cocher en magasin. Le catalogue et les réglages
(dont le choix du thème) restent accessibles.

**Synchronisation**
- Indicateur dans le header : « ↑ Sync... », « ✓ Synchronisé » ou
  « ⚠ Erreur sync » (un clic relance la sauvegarde).
- Si le Gist a été modifié depuis un autre appareil, l'application le signale
  au lieu d'écraser tes données.

## Créer le token GitHub

1. Connecte-toi à GitHub, puis ouvre
   [Settings → Developer settings → Personal access tokens → Tokens (classic)](https://github.com/settings/tokens/new?scopes=gist&description=Planning%20repas).
   Le lien pré-coche le bon scope.
2. Coche **uniquement** le scope `gist` et choisis une durée de validité.
3. Clique sur **Generate token** et copie le token (`ghp_…`) : GitHub ne
   l'affiche qu'une fois.

Le token reste uniquement dans le navigateur de l'appareil (`localStorage`).
Ne le partage jamais : il donne accès à tes Gists.

## Premier lancement

1. Ouvre le site et colle ton token, puis **Valider**.
2. Choisis **Créer un Gist privé**, ou saisis l'identifiant d'un Gist
   existant. Un Gist vide reçoit des données d'exemple.
3. Note l'identifiant du Gist (bouton **Copier**) : il sert à connecter tes
   autres appareils.

**Reprendre les données de l'ancien site** : dans **Réglages → Importer un
fichier JSON**, choisis le fichier exporté de l'ancien site. Il est converti
automatiquement :
- plat « double » → 2 portions ;
- « both » → midi + soir ;
- repas libres et notes conservés.

Le Gist de l'ancien site n'est pas modifié. Si on le saisit directement,
l'application refuse de l'utiliser pour ne pas casser l'ancien site.

Une autre personne peut utiliser la même adresse avec son propre token et son
propre Gist : ses données sont séparées des tiennes. Sur un appareil partagé,
utilise **Réglages → Se déconnecter de cet appareil**.

## Accéder au site depuis un autre appareil

1. Ouvre l'adresse du site (GitHub Pages, voir plus bas).
2. Saisis un token (le même ou un nouveau, avec le scope `gist`).
3. À l'étape 2, colle l'**identifiant du Gist** dans « Identifiant d'un Gist
   existant ». L'application démarre directement.

### Raccourci sur l'écran d'accueil du téléphone

- **Android (Chrome)** : menu ⋮ → **Ajouter à l'écran d'accueil** (ou
  **Installer l'application**).
- **iPhone (Safari)** : bouton Partager → **Sur l'écran d'accueil**.

Le site s'ouvre alors en plein écran, comme une application. Sur iPhone,
l'application de l'écran d'accueil ne partage pas la mémoire de Safari :
il faut y saisir une fois le token et l'identifiant du Gist.

**Voir une nouvelle version** : toucher le **bol du logo**, en haut à gauche.
C'est l'équivalent de Ctrl+F5, utilisable aussi dans l'application installée
(qui n'a pas de bouton « actualiser ») :
1. les modifications en attente sont d'abord synchronisées ;
2. chaque fichier du site est re-téléchargé sans passer par le cache. Sans ce
   bouton, GitHub Pages laisse le navigateur garder les fichiers environ
   10 minutes ;
3. la page est rechargée, et un message indique la version chargée.

L'icône de l'écran d'accueil n'est mise à jour qu'en supprimant puis en
recréant le raccourci. N'efface pas les données du site pour forcer la mise à
jour : le token et l'identifiant du Gist y sont enregistrés.

## Mise en ligne sur GitHub Pages

Dans le dépôt : **Settings → Pages → Build and deployment → Deploy from a
branch**, branche `main`, dossier `/ (root)`. Le site est ensuite servi à
l'adresse `https://<utilisateur>.github.io/<dépôt>/`. Tous les chemins sont
relatifs.

## Développement

- Tester en local via un serveur HTTP (les modules JavaScript ne
  fonctionnent pas en `file://`) :
  ```bash
  python3 -m http.server 8000
  ```
  puis ouvrir http://localhost:8000.
- Tests du calcul des semaines et de la nutrition (Node.js, sans
  dépendance) :
  ```bash
  node tests/week.test.mjs
  ```
- **Version** affichée en bas de page (`js/version.js`), à incrémenter à
  chaque commit :
  - majeure pour une refonte incompatible ;
  - mineure pour une fonctionnalité ;
  - correctif pour un `fix` ou un `style`.

### Organisation du code

| Dossier | Rôle |
| --- | --- |
| `js/core/` | Socle : accès au Gist, `Storage` (mémoire + sauvegarde temporisée), dates locales, modales, toasts, thème |
| `js/model/` | Règles métier : format des données et conversion, calcul des semaines, nutrition, planning, courses, catalogue |
| `js/views/` | Un fichier par écran ou formulaire |
| `css/` | Thèmes, composants, un fichier par écran, affichage mobile |
| `tests/` | Tests sans dépendance |
