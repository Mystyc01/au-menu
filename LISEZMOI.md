# Au menu : appli autonome

Application de planification des repas : menus de la semaine selon la saison, ton frigo,
ton budget et ton magasin, liste de courses automatique, carnet de recettes, mode cuisine.
Elle n'a besoin ni de Claude.ai, ni d'un serveur à toi.

| Partie | Comment ça marche | Coût |
|---|---|---|
| Menus, idées frigo, courses | Moteur intégré + ~95 recettes de base (`engine.js`, `data.js`), hors ligne | Gratuit |
| Synchro PC ↔ téléphone | Supabase (base de données en ligne) | Gratuit (offre gratuite) |
| Hébergement | GitHub Pages | Gratuit |
| IA (facultatif) | API Claude avec ta propre clé, appelée depuis l'appareil | Payé à l'usage sur ton compte développeur |

---

## Étape 1 : mettre l'appli en ligne (GitHub Pages)

1. Crée un compte sur https://github.com si tu n'en as pas.
2. En haut à droite : **+ → New repository**. Nom : `au-menu`. Coche **Public**. Clique **Create repository**.
3. Sur la page du dépôt vide, clique **uploading an existing file**.
4. Ouvre le dossier `C:\Users\maxen\Documents\appli-repas\autonome` dans l'Explorateur, sélectionne **tout son contenu**
   (y compris le dossier `icons`) et glisse-le dans la page. Clique **Commit changes**.
5. Dans le dépôt : **Settings → Pages**. Source : **Deploy from a branch**, branche **main**, dossier **/ (root)**. **Save**.
6. Après 1 à 2 minutes, l'adresse apparaît en haut de cette page, du type
   `https://TON-PSEUDO.github.io/au-menu/`. C'est l'adresse de ton appli.

Pour une mise à jour plus tard : **Add file → Upload files** et redépose les fichiers modifiés.

## Étape 2 : installer l'appli

- **Android (Chrome)** : ouvre l'adresse, menu **⋮ → Installer l'application**. Une icône « Au menu » apparaît
  avec tes autres applis ; elle s'ouvre en plein écran et marche hors connexion.
- **PC (Chrome ou Edge)** : ouvre l'adresse, clique l'icône d'installation à droite de la barre d'adresse.
  Elle s'ajoute au menu Démarrer ; tu peux l'épingler à la barre des tâches.

À ce stade tout fonctionne, mais chaque appareil garde ses propres données.

## Étape 3 : synchroniser PC et téléphone (Supabase)

> **Déjà fait** (20 décembre 2026) : projet Supabase `au-menu` créé (région Francfort), tables créées,
> adresses de connexion réglées, URL et clé déjà dans `config.js`.
> L'appli s'ouvre sur un écran de connexion (e-mail + mot de passe, « Créer un compte », « Mot de passe oublié »).
> À la première connexion, un questionnaire (régime, magasin, légumes et fruits aimés, budget…) remplit le profil.
> L'offre gratuite de Supabase limite l'envoi d'e-mails (confirmation, mot de passe oublié) à quelques-uns par heure.
> Le détail ci-dessous ne sert que si tu dois tout recréer.

1. Crée un compte sur https://supabase.com puis **New project** (nom : `au-menu`, région : Europe (Paris ou Frankfurt),
   choisis un mot de passe de base de données et garde-le de côté). Attends 1 à 2 minutes.
2. Menu de gauche **SQL Editor → New query** : copie tout le contenu du fichier `supabase.sql`, colle-le, clique **Run**.
3. Menu **Authentication → URL Configuration** :
   - **Site URL** : l'adresse de ton appli (`https://TON-PSEUDO.github.io/au-menu/`)
   - **Redirect URLs** : ajoute la même adresse.
4. Menu **Authentication → Emails → Magic Link** (modèle d'e-mail) : ajoute la ligne
   `Ton code : {{ .Token }}` dans le message, puis **Save**. Tu recevras ainsi un code à 6 chiffres en plus du lien.
5. Menu **Project Settings → API** (ou **Data API**) : copie **Project URL** et la clé **anon public**.
6. Dans l'appli : **Profil → Synchronisation**, colle l'URL et la clé, **Connecter**, puis entre ton e-mail et le code reçu.
7. Sur l'autre appareil : même chose avec **la même adresse e-mail**.

Astuce : pour ne pas recoller l'URL et la clé sur chaque appareil, tu peux les écrire dans `config.js`
avant l'étape 1 (la clé anon est faite pour être publique ; ce sont les règles du fichier `supabase.sql` qui protègent tes données).

## Étape 4 (facultatif) : activer l'IA Claude

Sans IA, l'appli compose déjà tes menus. Avec l'IA, elle peut en plus inventer des recettes, composer des menus
plus créatifs et analyser n'importe quelle recette collée.

1. Va sur https://platform.claude.com (compte développeur Anthropic, distinct de claude.ai), ajoute un moyen de paiement
   ou des crédits, puis **API Keys → Create Key**.
2. Dans l'appli : **Profil → Intelligence artificielle**, colle la clé, choisis le modèle, **Enregistrer**, puis **Tester**.

La clé reste uniquement sur l'appareil où tu la saisis (elle n'est jamais synchronisée ni envoyée ailleurs qu'à l'API Claude).
Ne la saisis que sur tes propres appareils. Tu peux fixer une limite de dépense dans la console Anthropic.

---

## Fichiers

| Fichier | Rôle |
|---|---|
| `index.html`, `styles.css` | Page et apparence |
| `app.js` | Écrans et actions |
| `engine.js` | Moteur de menus sans IA (saison, frigo, budget, magasin, variété) |
| `data.js` | Calendrier des fruits et légumes de saison, niveau de prix des enseignes, recettes de base |
| `sync.js` | Stockage sur l'appareil + synchronisation Supabase |
| `ai.js` | Appels à l'API Claude (facultatif) |
| `config.js` | URL et clé Supabase (facultatif) |
| `sw.js`, `manifest.webmanifest`, `icons/` | Installation et fonctionnement hors ligne |
| `supabase.sql` | Création de la base de synchronisation |

Pour ajouter des recettes de base au moteur, ajoute des lignes `R(...)` dans `data.js` (recettes pour 4 portions,
coût par portion en euros, étiquettes séparées par des espaces : `veg`, `poisson`, `porc`, `boeuf`, `volaille`,
`gluten`, `lactose`, `oeuf`, `rapide`, `four`, `soupe`, `salade`, `batch`, `emporter`…).
