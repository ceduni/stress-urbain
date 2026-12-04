# CivAlert Mobile

Application citoyenne CivAlert en React Native (Expo SDK 58, Expo Router).
Le backend Express de `server` reste le même.

## État de la conversion

Étape 1 (fait)
- Bienvenue, accès, création de compte, connexion, accueil et profil
- Connexion à l'API Express avec la session par cookie

Étape 2 (à faire)
- Parcours de signalement (localisation avec carte, zone, catégorie)
- L'écran `signalement/localisation` est pour l'instant un écran temporaire

## Lancer l'application

1. Installer les dépendances

```bash
npm install
```

2. Créer le fichier `.env` à partir de `.env.example` et mettre l'adresse IP du Mac

```bash
cp .env.example .env
ipconfig getifaddr en0
```

Le téléphone et le Mac doivent être sur le même Wi-Fi.

3. Lancer le backend dans un autre terminal (dossier `server`)

```bash
npm run dev
```

4. Lancer l'application

```bash
npx expo start
```

Scanner le QR code avec l'application Expo Go sur le téléphone.

## Structure

```text
src/
├── app/              Écrans (chaque fichier est une route Expo Router)
│   ├── _layout.tsx   Polices et navigation
│   ├── index.tsx     Bienvenue
│   ├── acces.tsx
│   ├── creer-compte.tsx
│   ├── connexion.tsx
│   ├── accueil.tsx
│   ├── profil.tsx
│   └── signalement/
├── assets/icons.tsx  Icônes SVG de la maquette
├── components/       Composants réutilisés (champs, boutons, navigation)
├── hooks/            useCurrentUser
├── services/         authApi
└── theme.ts          Couleurs et polices
```
