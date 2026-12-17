# CivAlert, cartographie du stress urbain

Projet IFT3150, Université de Montréal, automne 2026.

CivAlert permet aux citoyens de signaler les moments de stress qu'ils vivent en ville, par exemple une traverse dangereuse, un trottoir abîmé ou un éclairage en panne. L'application détecte la zone où se trouve le citoyen (école, parc, station de transport...) à partir des données OpenStreetMap, propose les catégories de problèmes adaptées à cette zone, puis pose des questions propres à la zone et à la catégorie choisies.

Les signalements sont pensés pour servir aux urbanistes. Un site web séparé, réservé aux urbanistes, montre les signalements sur une carte, des statistiques simples et un score de priorité pour décider quoi corriger en premier.

Site de suivi du projet, https://github.com/emnagarna/stress-urbain

## Fonctionnalités

### Application citoyenne

- Création de compte et connexion, avec une session gardée sur le serveur.
- Signalement sur une seule page, avec la carte toujours visible et un panneau qui change à chaque étape.
  1. Choisir le lieu, avec la position GPS, une adresse de Montréal ou un point touché sur la carte.
  2. Confirmer la zone détectée automatiquement.
  3. Choisir le problème. La carte ne montre alors que les signalements utiles.
  4. Si le même problème a déjà été signalé à moins de 50 m, voir un résumé anonyme et le rejoindre avec "Moi aussi".
- Noisette, un écureuil animé qui accompagne le citoyen de la page de bienvenue jusqu'à la confirmation. Il réagit à chaque étape avec une petite phrase, montre le même niveau de stress que le citoyen (il transpire et tremble aux niveaux 4 et 5) et fait sourire quand on le touche.
- Formulaire allégé, avec la photo en haut, les questions sur le problème, puis le niveau de stress (échelle de visages) et la nature du stress. Les questions facultatives sont repliées, une flèche affiche leurs réponses. Pour un "Moi aussi", seules les questions sur le ressenti sont posées.
- Numéro de référence donné à chaque signalement envoyé.
- Accueil avec les compteurs (envoyés, en cours, résolus) et les derniers signalements.
- Liste et détail de mes signalements.
- Carte de tous les signalements, regroupés en bulles (un "Moi aussi" avec son signalement d'origine, et le même problème à moins de 25 m), avec des filtres par auteur, période, statut, zone et catégorie.

### Site des urbanistes

- Connexion réservée aux comptes qui ont le rôle urbaniste.
- Vue d'ensemble avec quatre chiffres clés (signalements, citoyens différents, stress moyen, part des niveaux 4 et 5) et quatre graphes (signalements par semaine, répartition des niveaux de stress, stress moyen par type de problème et par type de lieu).
- Carte de Montréal où chaque point réunit les signalements du même problème à moins de 25 m. Sa couleur montre le stress moyen, et un clic affiche le détail du lieu.
- Tableau des signalements, avec une ligne par problème et le détail de chaque "Moi aussi" et de son niveau de stress.
- Page Priorités qui classe les lieux encore ouverts selon un score sur 25.
- Filtres par période, type de problème, type de lieu et statut, gardés d'une page à l'autre.

### Score de priorité

Le score additionne cinq facteurs notés de 1 à 5, pour un total sur 25. Il est calculé par le serveur pour chaque lieu où un problème est encore ouvert.

| Facteur | Calcul |
| --- | --- |
| Fréquence | nombre de personnes différentes, 1 = 1, 2 = 2, 3 à 4 = 3, 5 à 9 = 4, 10 et plus = 5 |
| Intensité | stress moyen des signalements, de 1 à 5 |
| Persistance | temps entre le premier et le dernier signalement, moins d'une semaine = 1, moins d'un mois = 2, moins de 3 mois = 3, moins de 6 mois = 4, 6 mois et plus = 5 |
| Vulnérabilité | type de lieu, école ou garderie = 5, résidence pour aînés ou hôpital = 4, station de transport = 3, piste cyclable = 2, parc ou rue résidentielle = 1 |
| Proximité | distance au lieu sensible le plus proche (école, garderie, hôpital, clinique, résidence pour aînés), moins de 50 m = 5, moins de 100 m = 4, moins de 200 m = 3, moins de 500 m = 2, plus loin = 1 |

Classes de priorité, critique de 20 à 25, sérieux de 15 à 19, modéré de 10 à 14, faible de 5 à 9.

## Technologies

| Partie | Outils |
| --- | --- |
| Application mobile | React Native, Expo SDK 58, expo-router, react-native-maps, lucide-react-native |
| Site des urbanistes | React, Vite, React Router, Leaflet (react-leaflet), Recharts |
| Serveur | Node.js, Express 5, TypeScript, zod, express-session |
| Base de données | PostgreSQL, PostGIS |
| Données ouvertes | OpenStreetMap (zones, lieux nommés, fond de carte du site), portail de données ouvertes de Montréal (adresses) |

La carte utilise Apple Maps sur iPhone et Google Maps sur Android, grâce à react-native-maps.

## Architecture

```text
Application mobile (Expo)  --+
                             +-->  API Express (port 3001)  -->  PostgreSQL et PostGIS
Site des urbanistes (Vite) --+            |
                                          +-->  dossier uploads (photos)
```

L'application et le site ne parlent jamais directement à la base. Ils passent toujours par l'API. Tous les calculs (moyennes, regroupements, score) sont faits par le serveur, en SQL.

## Structure du dépôt

```text
civalert-final/
├── server/                     API Express
│   └── src/
│       ├── index.ts            point de départ du serveur
│       ├── routes/             auth, reports, zones, addresses, urbaniste (site des urbanistes)
│       ├── middleware/         vérifie que l'utilisateur est connecté, ou qu'il est urbaniste
│       ├── database/
│       │   ├── pool.ts         connexion à PostgreSQL
│       │   ├── migrations/     scripts SQL qui créent la base, dans l'ordre
│       │   ├── scripts/        nettoyage d'une base installée avec les anciennes migrations
│       │   └── osm/            filtres Lua pour importer OpenStreetMap
│       ├── scripts/            import des adresses de Montréal
│       └── types/
└── mobile/                     application citoyenne
    └── src/
        ├── app/                un fichier par écran (expo-router)
        │   ├── signalement/    la page de signalement, le formulaire et la confirmation
        │   └── mes-signalements/
        ├── components/         boutons, cartes, barre du bas, icônes des catégories
        ├── services/           appels à l'API et brouillon du signalement
        ├── hooks/
        ├── assets/             logo et dessins SVG
        └── theme.ts            couleurs et polices
├── web/                        site des urbanistes
│   └── src/
│       ├── main.tsx            point de départ du site
│       ├── App.tsx             menu et choix de la page
│       ├── pages/              vue d'ensemble, carte, signalements, priorités, connexion
│       ├── components/         menu, filtres, cartes de chiffres, graphes
│       ├── services/api.ts     appels à l'API
│       └── styles.css          couleurs et mise en page
```

Les dossiers `node_modules`, `.expo`, `ios`, `android`, `web/dist` et `server/uploads` sont générés automatiquement et ne sont pas versionnés.

## Prérequis

- Node.js 22 ou plus récent
- PostgreSQL avec l'extension PostGIS
- osm2pgsql et osmium, pour importer les données OpenStreetMap
- Pour tester sur téléphone, l'application Expo Go. Pour tester sur Mac, Xcode et son simulateur iPhone.

Sur macOS, avec Homebrew

```bash
brew install postgresql postgis osm2pgsql osmium-tool
```

## 1. Base de données

Créer la base et activer PostGIS

```bash
createdb civalert
psql -d civalert -c "CREATE EXTENSION IF NOT EXISTS postgis;"
```

Appliquer les premières migrations

```bash
psql -d civalert -f server/src/database/migrations/001_create_users.sql
psql -d civalert -f server/src/database/migrations/002_update_age_groups.sql
psql -d civalert -f server/src/database/migrations/003_create_reports.sql
psql -d civalert -f server/src/database/migrations/004_seed_categories.sql
```

### Données OpenStreetMap

La migration 005 utilise la table `osm_zone_features`. Il faut donc importer OpenStreetMap avant de continuer.

1. Télécharger l'extrait du Québec sur Geofabrik, https://download.geofabrik.de/north-america/canada/quebec.html
2. Découper la région de Montréal

```bash
osmium extract -b -74.0,45.40,-73.47,45.71 quebec-latest.osm.pbf -o montreal.osm.pbf
```

3. Importer avec le filtre Lua du projet, qui garde seulement les lieux utiles

```bash
osm2pgsql -d civalert -O flex -S server/src/database/osm/civalert.lua montreal.osm.pbf
```

Les fichiers `.pbf` ne sont pas versionnés, ils sont trop lourds.

Appliquer ensuite les autres migrations, dans l'ordre. Les numéros 006, 011, 012 et 015 n'existent plus, les anciennes versions du formulaire ont été regroupées dans la migration 010, qui crée directement le formulaire actuel. L'ancien formulaire reste visible dans l'historique git, avec l'étiquette `avant-nettoyage-migrations`.

```bash
psql -d civalert -f server/src/database/migrations/005_zone_detection.sql
psql -d civalert -f server/src/database/migrations/007_create_addresses.sql
psql -d civalert -f server/src/database/migrations/008_optimize_address_search.sql
psql -d civalert -f server/src/database/migrations/009_distance_only_zone_detection.sql
psql -d civalert -f server/src/database/migrations/010_formulaire.sql
psql -d civalert -f server/src/database/migrations/013_moi_aussi.sql
psql -d civalert -f server/src/database/migrations/016_role_urbaniste.sql
```

Pour une base installée avant ce regroupement (avec les anciennes migrations 010, 011, 012 et 015), lancer une seule fois le script de nettoyage, qui supprime les questions retirées

```bash
psql -d civalert -f server/src/database/scripts/nettoyage_formulaire.sql
```

La migration 016 ajoute un rôle aux comptes. Pour donner accès au site des urbanistes à un compte

```bash
psql -d civalert -c "UPDATE users SET role = 'urbanist' WHERE email = 'adresse@exemple.com';"
```

### Lieux nommés (recherche par nom)

Pour pouvoir chercher un lieu par son nom (CEPSUM, Université de Montréal, un lycée...), on importe aussi les lieux nommés d'OpenStreetMap avec un second filtre Lua, puis on lance la migration 014. Cet import ne touche pas aux autres tables.

```bash
osm2pgsql -d civalert -O flex -S server/src/database/osm/places.lua montreal.osm.pbf
psql -d civalert -f server/src/database/migrations/014_recherche_lieux.sql
```

Si on refait cet import plus tard, il faut relancer la migration 014, qui recrée l'index de recherche.

### Adresses de Montréal

Le script télécharge le jeu de données "Adresse ponctuelle" de la Ville de Montréal avec l'API CKAN du portail de données ouvertes, puis le met dans la table `municipal_addresses`. On le lance une seule fois.

```bash
cd server
npm install
npx tsx src/scripts/importAddresses.ts
```

## 2. Serveur

Créer le fichier `server/.env` avec ces variables

| Variable | Rôle | Exemple |
| --- | --- | --- |
| `PGHOST` | adresse de PostgreSQL | `localhost` |
| `PGPORT` | port de PostgreSQL | `5432` |
| `PGDATABASE` | nom de la base | `civalert` |
| `PGUSER` | utilisateur PostgreSQL | ton nom d'utilisateur |
| `PGPASSWORD` | mot de passe PostgreSQL | |
| `PORT` | port de l'API | `3001` |
| `SESSION_SECRET` | longue chaîne aléatoire qui protège les sessions | |
| `CLIENT_ORIGIN` | adresse d'un client web autorisé, seulement si on teste la version web | `http://localhost:8081` |

Pour générer un `SESSION_SECRET`

```bash
openssl rand -hex 32
```

Lancer l'API

```bash
cd server
npm install
npm run dev
```

L'API répond sur `http://localhost:3001`. La route `/api/health` vérifie que le serveur et la base fonctionnent.

## 3. Application mobile

```bash
cd mobile
npm install
cp .env.example .env
```

`EXPO_PUBLIC_API_URL` dans `mobile/.env` doit contenir l'adresse de l'API vue depuis l'appareil qui fait tourner l'app.

### Sur le simulateur iPhone (Mac)

Le simulateur tourne sur le Mac, donc `localhost` fonctionne.

```text
EXPO_PUBLIC_API_URL=http://localhost:3001
```

```bash
npx expo start --clear
```

Appuyer ensuite sur `i` pour ouvrir le simulateur. Dans le simulateur, on déplace la carte en cliquant et glissant, et on zoome en glissant avec la touche Option enfoncée.

### Sur un téléphone, même réseau que l'ordinateur

Sur un téléphone, `localhost` désigne le téléphone lui-même. Il faut mettre l'adresse IP de l'ordinateur, obtenue avec `ipconfig getifaddr en0`.

```text
EXPO_PUBLIC_API_URL=http://192.168.x.x:3001
```

```bash
npx expo start
```

Scanner le QR code avec Expo Go.

### Sur un téléphone, avec des tunnels

Certains réseaux, comme eduroam, bloquent les connexions entre appareils. Dans ce cas, créer un tunnel pour l'API dans un autre terminal.

```bash
cloudflared tunnel --url http://localhost:3001
```

Mettre l'adresse `https://....trycloudflare.com` affichée dans `mobile/.env`, puis lancer Expo avec son propre tunnel.

```bash
npx expo login
npx expo start --tunnel ngrok --clear
```

L'adresse Cloudflare change à chaque lancement, il faut donc la mettre à jour dans `.env`. Les tunnels servent seulement au développement. Une version hébergée, testable sans tunnel, est en préparation.

## 4. Site des urbanistes

Le site a besoin du serveur. En développement, Vite envoie toutes les adresses `/api` au serveur sur le port 3001, il n'y a donc rien à configurer.

```bash
cd web
npm install
npm run dev
```

Le site s'ouvre sur `http://localhost:5173`. Pour s'y connecter, il faut un compte créé dans l'application, puis lui donner le rôle urbaniste

```bash
psql -d civalert -c "UPDATE users SET role = 'urbanist' WHERE email = 'adresse@exemple.com';"
```

Un compte citoyen qui essaie de se connecter au site voit le message "Ce compte n'a pas accès au site des urbanistes".

## Vérifier le code

```bash
cd server
npm run typecheck
cd ../mobile
npm run typecheck
cd ../web
npm run typecheck
```

## Sécurité

Les fichiers `.env` contiennent le mot de passe de la base et le secret des sessions. Ils ne doivent jamais être ajoutés à git. Les photos envoyées par les utilisateurs (`server/uploads`) et les données importées (`server/data`, fichiers `.pbf`) ne sont pas versionnées non plus.

Les routes du site des urbanistes (`/api/urbaniste/...`) répondent seulement aux comptes urbanistes connectés. Le rôle est relu dans la base à chaque demande, donc retirer l'accès à quelqu'un fonctionne tout de suite. Ces routes ne renvoient aucune information personnelle sur les citoyens, ni nom, ni courriel, ni description écrite.
