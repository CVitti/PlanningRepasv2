# Planning repas

**Planning repas** sert à préparer les repas de la semaine et à en tirer la
liste de courses. On l'utilise depuis un ordinateur ou un téléphone, et les
données suivent d'un appareil à l'autre.

Adresse du site : **https://cvitti.github.io/PlanningRepasv2/**

---

## 1. Présentation

### Le planning de la semaine
- Une grille par semaine : un jour par ligne, et trois créneaux par jour
  (petit-déjeuner, midi et soir).
- La semaine n'a pas besoin de commencer le lundi. Elle peut aller par exemple
  du vendredi soir au vendredi midi suivant, pour suivre le rythme des courses.
- On place un plat en le **glissant** depuis la liste des plats. Un plat déjà
  placé se déplace ou s'échange avec un autre de la même façon.
- Un créneau peut être marqué **« Libre »** (restaurant, pique-nique…), avec
  une note et, si besoin, les ingrédients à prévoir avec leur quantité.
- Un **cadenas** protège un créneau : il ne peut plus être modifié par erreur
  et n'est pas effacé quand on vide la semaine.
- Les repas passés sont grisés. Le prochain repas est mis en couleur et le
  jour en cours est encadré.
- Un plat placé plusieurs fois dans la semaine (préparé pour plusieurs repas)
  prend la même couleur partout. S'il manque une portion, le plat est encadré
  en orange.
- Les flèches changent de semaine. L'icône **calendrier** ramène à la semaine
  en cours.

### Le catalogue
- **Ingrédients** : unité, rayon (catégorie), magasin et valeurs
  nutritionnelles.
- **Plats** : ingrédients et quantités par portion, créneaux possibles,
  nombre de portions préparées en une fois, et étapes de la recette. Les
  calories et les nutriments sont calculés automatiquement.
- **Catégories**, **magasins** (chacun avec sa couleur) et **unités**.

### La liste de courses
- Un clic **importe une semaine du planning** : les ingrédients de tous les
  plats, et ceux des repas libres, sont additionnés et rangés par magasin,
  puis par rayon.
- Le site prévient si la semaine a déjà été importée. Pour la semaine en
  cours, les repas déjà passés ne sont pas repris.
- On peut ajouter des articles à la main, et garder des **favoris** pour les
  achats réguliers.
- Sur le téléphone, la liste se coche en magasin.

### Sur le téléphone
- Le planning s'affiche jour par jour, et la liste de courses se coche d'un
  doigt.
- Le site peut être **installé sur l'écran d'accueil** comme une application.

### Les réglages (roue dentée en haut à droite)
- Début et fin de la semaine, heures à partir desquelles un repas est passé,
  nombre de semaines consultables.
- Thème de couleurs : plusieurs thèmes clairs, un sombre, ou automatique.
- Sauvegarde dans un fichier et restauration.

---

## 2. Créer son accès

Le site n'a pas de compte à lui : les données sont rangées dans **ton propre
espace GitHub**, dans un « Gist » privé, c'est-à-dire un petit fichier que
toi seul peux voir. Chaque personne qui utilise le site a donc ses propres
données, séparées de celles des autres. Il faut :

### Étape 1 — Un compte GitHub (gratuit)
Si tu n'en as pas, crée-le sur **https://github.com/signup**.

### Étape 2 — Une clé d'accès (« token »)
Le site a besoin de cette clé pour lire et enregistrer tes données dans ton
espace GitHub.

1. Connecté à GitHub, ouvre
   **https://github.com/settings/tokens/new?scopes=gist&description=Planning%20repas**.
   La page est déjà préremplie.
2. Vérifie que seule la case **`gist`** est cochée. Choisis une durée de
   validité, par exemple « No expiration » pour ne pas avoir à la refaire.
3. Clique sur **Generate token** en bas de la page.
4. **Copie la clé** affichée (elle commence par `ghp_`) : GitHub ne la montre
   qu'une seule fois.

La clé reste uniquement dans le navigateur de l'appareil. Ne la partage
jamais : elle donne accès à tes Gists.

### Étape 3 — Le premier lancement
1. Ouvre **https://cvitti.github.io/PlanningRepasv2/**.
2. Colle la clé puis clique sur **Valider**.
3. Clique sur **Créer un Gist privé** : le site crée ton espace de données et
   le remplit avec quelques exemples.
4. **Note l'identifiant du Gist** affiché (bouton **Copier**) : il sert à
   ouvrir les mêmes données sur tes autres appareils. Tu le retrouves aussi
   dans les Réglages, rubrique « Compte ».

Tes Gists sont visibles à tout moment sur **https://gist.github.com/**.

### Sur un autre appareil (téléphone, autre ordinateur)
1. Ouvre l'adresse du site et colle ta clé (la même, ou une nouvelle créée à
   l'étape 2).
2. Colle l'**identifiant du Gist** dans « Identifiant d'un Gist existant »,
   puis **Utiliser ce Gist**.

### Lien de connexion (facultatif)
Pour un appareil qui oublie tout à chaque session (navigation privée,
ordinateur partagé ou professionnel…), un lien peut te connecter sans rien
saisir :

```
https://<adresse du site>/#token=<ta clé>&gist=<identifiant du Gist>
```

- Sur un appareil déjà connecté, **Réglages → Compte → Copier le lien de
  connexion** le prépare pour toi. Enregistre-le en favori sur l'autre
  appareil.
- La connexion ne vaut que pour l'onglet ouvert : tout est effacé à sa
  fermeture. La clé est retirée de la barre d'adresse dès l'ouverture et
  n'est jamais envoyée au serveur du site.
- Ce lien contient ta clé : garde-le aussi secret qu'elle. S'il est perdu ou
  partagé, supprime la clé sur
  [github.com/settings/tokens](https://github.com/settings/tokens) et crées-en
  une nouvelle.

### Installer le site sur le téléphone
- **iPhone (Safari)** : bouton Partager → **Sur l'écran d'accueil**.
- **Android (Chrome)** : menu ⋮ → **Ajouter à l'écran d'accueil** (ou
  **Installer l'application**).

Sur iPhone, l'application de l'écran d'accueil ne partage pas la mémoire de
Safari : il faut y saisir une fois la clé et l'identifiant du Gist.

---

## 3. Guide de démarrage

Le site démarre avec quelques données d'exemple. Tu peux les modifier ou les
supprimer au fur et à mesure. L'ordre conseillé :

### 1. Régler sa semaine (Réglages)
- **Fenêtre du planning** : le jour et le repas qui ouvrent la semaine, puis
  ceux qui la ferment. Le nombre de repas s'affiche en direct. Exemple : du
  vendredi soir au vendredi midi si tu fais les courses le vendredi.
- **Créneaux dépassés** : l'heure à partir de laquelle un repas est considéré
  comme passé (par défaut 9 h, 14 h et 21 h).
- **Navigation** : le nombre de semaines passées et à venir consultables. Les
  semaines plus anciennes sont effacées automatiquement.
- **Thème** : au choix (sombre par défaut). Il est propre à chaque appareil.

### 2. Préparer le catalogue (onglet Catalogue)
Dans cet ordre, car chaque étape sert à la suivante :
1. **Magasins** : les enseignes où tu fais tes courses, chacune avec une
   couleur. La liste de courses est rangée par magasin.
2. **Catégories** : les rayons (fruits et légumes, épicerie…). « Autres »
   existe toujours et sert par défaut.
3. **Unités** : les plus courantes sont déjà là (g, kg, cl, unité…). Ajoute
   celles qui te manquent.
4. **Ingrédients** : nom, unité, rayon et magasin. Pour une unité qui n'est
   pas un poids (une pièce, une boîte…), indique son équivalent en grammes :
   il sert au calcul des calories. Les valeurs nutritionnelles sont
   facultatives.
5. **Plats** : glisse les ingrédients dans la composition et règle les
   quantités **pour une portion**. Indique :
   - les créneaux où le plat peut être servi (petit-déjeuner, midi, soir) ;
   - le nombre de portions préparées en une fois (2 pour un plat cuisiné pour
     deux repas) ;
   - les étapes de la recette, si tu veux.

Changer l'unité d'un ingrédient déjà utilisé : le site propose de convertir
les quantités des plats concernés (par exemple 80 g → 0,08 kg).

### 3. Remplir la semaine (onglet Planning)
- Glisse les plats de la liste de droite vers les créneaux. Les filtres en
  haut de la liste montrent les plats d'un seul créneau.
- Un plat de petit-déjeuner se place en un clic sur tous les
  petits-déjeuners de la semaine, avec le bouton calendrier de sa carte.
- **Libre** sur un créneau vide marque un repas sans plat du catalogue. Un
  clic sur la carte ajoute une note. Le bouton liste, à côté du panier,
  permet de cocher les ingrédients à prévoir et d'indiquer leur quantité pour
  ce repas. Ces ingrédients sont repris par l'import de la semaine dans la
  liste de courses ; le bouton panier les y ajoute aussi à l'unité. Sans
  ingrédient, il y ajoute le repas lui-même, comme pense-bête.
- Le **cadenas** d'un créneau le protège. La corbeille en haut à droite vide
  la semaine, sauf les créneaux protégés.
- L'œil d'un plat ouvre sa fiche : ingrédients, quantités pour les portions
  restantes, valeurs nutritionnelles et recette. Sur téléphone, chaque
  ingrédient se déplie pour afficher ses valeurs nutritionnelles.

### 4. Faire les courses (onglet Courses)
1. Sur l'ordinateur, choisis la semaine avec les flèches de « Importer une
   semaine » (la semaine suivante par défaut), puis **Importer**.
2. Complète avec des articles ajoutés à la main ou avec tes **favoris**.
3. En magasin, coche les articles sur le téléphone. Supprime ensuite les
   articles cochés avec **Supprimer les cochés**.

### 5. Au quotidien
- **Synchronisation** : l'indicateur en haut affiche « ✓ Synchronisé » quand
  tout est enregistré. Si les données ont été modifiées sur un autre appareil,
  le site le signale au lieu d'écraser quoi que ce soit.
- **Voir une nouvelle version du site** : touche le **bol** du logo, en haut
  à gauche. C'est l'équivalent de Ctrl+F5, utile surtout dans l'application
  installée sur le téléphone.
- **Sauvegarde** : Réglages → **Exporter une sauvegarde** enregistre toutes
  les données dans un fichier. **Importer un fichier JSON** les restaure. Ce
  bouton accepte aussi le fichier exporté de l'ancien site, converti
  automatiquement.
- **Appareil partagé** : Réglages → **Se déconnecter de cet appareil** efface
  la clé et l'identifiant du Gist de ce navigateur. Les données restent dans
  le Gist.
