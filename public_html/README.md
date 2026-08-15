# Bouddha & Co

Site statique en francais pour presenter l'univers familial de Bouddha & Co, publier des BD communautaires et les administrer.

## Demarrage local

### Apercu statique

Depuis le dossier `public_html` :

```sh
python3 -m http.server 4173
```

Ouvrir ensuite `http://localhost:4173/`.

Le serveur Python sert uniquement les fichiers statiques. Les fonctions de comptes, de creations et de commentaires reposent sur le stockage du navigateur lorsque aucune API n'est disponible. Les dons Stripe restent volontairement indisponibles dans ce mode.

### Serveur avec dons Stripe

Le paiement reel doit etre servi par Node, jamais par le serveur Python statique :

```sh
cp .env.example .env
npm install
npm start
```

Renseigner les cles Stripe uniquement dans `.env`, directement sur la machine ou la plateforme d'hebergement. Ne jamais les copier dans le navigateur, les fichiers HTML, JavaScript public ou une conversation.

## Structure

| Emplacement | Role |
| --- | --- |
| `index.html` | Page publique, profil utilisateur et publication de BD. |
| `admin-login.html` | Connexion a l'espace d'administration. |
| `admin.html` | Dashboard : creations, apercu, commentaires, validation et droits. |
| `reset-password.html` | Parcours de reinitialisation du mot de passe. |
| `assets/js/app.js` | Interactions de la page publique, profil, lecture et soumissions. |
| `assets/js/admin.js` | Authentification, dashboard, commentaires et gestion des droits. |
| `assets/css/style.css` | Styles responsives communs. |
| `assets/discord-public-channels.json` | Liste blanche des canaux Discord publics affiches dans le menu. |
| `server.js` | Serveur Express : pages statiques, sessions Stripe Checkout et webhook signe. |
| `.env.example` | Modele de configuration sans secret. |
| `assets/` | Images, couvertures et ressources visuelles. |

## Parcours principaux

### Canaux Discord publics

Les discussions communautaires se passent sur Discord. Le menu de discussion de l'accueil lit `assets/discord-public-channels.json` et ne propose que les canaux explicitement declares dans ce fichier. Le site ne lit pas les messages Discord et ne publie rien dans Discord.

Pour ajouter un canal public, ajouter une entree avec son nom d'affichage, son identifiant et son lien Discord exact :

```json
{
	"id": "IDENTIFIANT_DU_CANAL",
	"label": "Nom du canal",
	"url": "https://discord.com/channels/1531156784897851402/IDENTIFIANT_DU_CANAL",
	"position": 1
}
```

Chaque lien doit rester dans le serveur `1531156784897851402`. Cette liste blanche est volontaire : Discord ne permet pas a un site web de decouvrir de maniere fiable les salons publics avec un simple lien de canal, sans bot ou autorisation d'administration.

### Visiteur et membre

1. Creer un compte ou se connecter depuis l'accueil.
2. Ouvrir la chronique et choisir `Ajouter une histoire`.
3. Completer le titre, le resume, les fichiers et le statut `Auteur` ou `Autrice`.
4. Publier la BD ; le compte passe une seule fois de `Membre` a `Auteur` ou `Autrice`, avec une celebration plein ecran.
5. Le credit de la BD s'affiche ensuite sous la forme `Auteur : Nom` ou `Autrice : Nom`.
6. Consulter les commentaires recus depuis `Mes creations` dans le profil.

### Rangs et droits

| Rang | Obtention | Droits de gestion |
| --- | --- | --- |
| `Membre` | Rang attribue a chaque nouveau compte, y compris via Apple. | Aucun droit d'administration. |
| `Auteur` / `Autrice` | Attribue apres la premiere BD publiee. | Aucun droit d'administration. |
| `Administrateur` | Attribue depuis le dashboard. | Validation des soumissions et gestion du contenu. |
| `Super administrateur` | Compte de reference. | Gestion complete des utilisateurs, roles et contenus. |

Le rang `Auteur` ou `Autrice` est decoratif et editorial : il ne donne pas acces au dashboard. Les chapitres officiels affichent le credit `Auteur : Bouddha`.

### Administration

1. Se connecter depuis `admin-login.html` avec un compte administrateur.
2. Consulter les creations classees par auteur ou autrice.
3. Utiliser `Apercu` pour parcourir les planches, `Commenter` pour laisser un message, puis valider ou supprimer la creation.
4. Gerer les roles et droits depuis le bas du dashboard.

## Donnees locales

Les cles suivantes sont utilisees dans `localStorage` :

| Cle | Contenu |
| --- | --- |
| `bouddha-admin-auth` | Session utilisateur courante. |
| `bouddha-admin-accounts` | Comptes et droits. |
| `bouddha-manuscripts` | Creations publiees et leurs pages. |
| `bouddha-manuscript-comments` | Commentaires de l'administration. |
| `bouddha-app-database-v1` | Copie de travail pour les comptes et la session. |
| `bouddha-author-promotion-celebrated:<identite>` | Marqueur qui empeche la celebration Auteur/Autrice de se rejouer. |

Les donnees locales restent liees au navigateur et a son appareil. Elles ne constituent pas une base de donnees partagee entre plusieurs appareils.

## Dons Stripe

Le site utilise Stripe Checkout heberge pour les dons. Le navigateur ne collecte jamais de données bancaires du bénéficiaire, ni numéro de carte, ni clé Stripe.

- Les donateurs choisissent un montant, une devise, un moyen de paiement et une frequence : `Ponctuel`, `Hebdomadaire` ou `Mensuel`.
- La carte accepte EUR, USD et GBP, en don ponctuel ou recurrent.
- Les dons recurrents exigent un consentement explicite et sont geres par Stripe en abonnement ; le donateur peut ensuite ouvrir le portail Stripe pour les modifier ou les annuler.
- Le virement bancaire est configure pour la France et disponible uniquement en EUR pour les dons ponctuels. Stripe fournit les instructions et la reference de virement au donateur.
- Les coordonnees de versement sont configurees uniquement dans le Dashboard Stripe, via le bloc `Stripe` du dashboard d'administration.
- Les virements sont asynchrones : ne pas les considerer comme recus avant l'evenement Stripe correspondant.

Consulter [docs/STRIPE_DONATIONS.md](docs/STRIPE_DONATIONS.md) avant de passer en mode reel.

## Verification avant livraison

```sh
node --check assets/js/app.js
node --check assets/js/admin.js
```

Verifier aussi dans un navigateur :

1. L'accueil, les ancres de navigation et le lecteur de BD.
2. La creation d'une BD avec `Auteur` puis `Autrice`.
3. L'apercu, le commentaire, la notification et la suppression depuis le dashboard.
4. L'affichage mobile et desktop.
5. `robots.txt` et `sitemap.xml` apres deploiement HTTPS.

## Deploiement et securite

Publier le contenu complet de `public_html` a la racine HTTPS du domaine. Le domaine configure pour le SEO est `https://bouddhaandco.fr`; si le domaine final est different, le remplacer dans `index.html`, `robots.txt` et `sitemap.xml` avant la mise en ligne.

L'authentification actuelle, les mots de passe et les donnees de creations sont geres cote navigateur. Ce fonctionnement convient a une demonstration locale, mais pas a une administration exposee publiquement. Avant une vraie mise en production, ajouter une API HTTPS avec :

- comptes et mots de passe haches cote serveur ;
- sessions securisees ;
- controle des droits cote serveur ;
- stockage partage des creations et commentaires ;
- sauvegardes et journalisation des actions d'administration.

Consulter [docs/SEO.md](docs/SEO.md) pour la configuration du referencement.
