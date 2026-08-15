# Checklist de deploiement IONOS (bouddha.io)

## 1) Verifications locales avant upload

- Ouvrir [public_html/index.html](public_html/index.html) dans le navigateur.
- Verifier que les CSS se chargent: [public_html/assets/css/style.css](public_html/assets/css/style.css).
- Verifier que le JS se charge: [public_html/assets/js/app.js](public_html/assets/js/app.js).
- Verifier que toutes les images existent:
  - [public_html/assets/images/portrait-placeholder.svg](public_html/assets/images/portrait-placeholder.svg)
  - [public_html/assets/images/univers-placeholder.svg](public_html/assets/images/univers-placeholder.svg)
  - [public_html/assets/images/livre-placeholder.svg](public_html/assets/images/livre-placeholder.svg)
  - [public_html/assets/images/bd-placeholder.svg](public_html/assets/images/bd-placeholder.svg)
- Verifier les liens du menu (ancres): univers, famille, livres, bd, edison.

## 2) Structure attendue cote serveur

Le document racine du domaine doit contenir directement:

- index.html
- assets/
  - css/style.css
  - js/app.js
  - images/*.svg

Important: ne pas uploader un dossier parent supplementaire au-dessus de public_html.

## 3) Connexion FileZilla

- Hote: serveur FTP IONOS fourni dans ton espace client.
- Identifiant: utilisateur FTP IONOS.
- Mot de passe: mot de passe FTP IONOS.
- Port: 21 (FTP explicite TLS) ou celui indique par IONOS.

## 4) Upload propre

- Dans FileZilla (local), ouvrir le dossier projet puis entrer dans public_html.
- Dans FileZilla (distant), ouvrir le repertoire racine du domaine bouddha.io.
- Glisser-deposer le contenu de public_html (pas le dossier parent), donc index.html + assets.
- Ecraser les anciens fichiers si tu fais une mise a jour.

## 5) Permissions recommandees

- Dossiers: 755
- Fichiers: 644

## 6) Cartes d histoires publiques

Les histoires ajoutees par le formulaire sont maintenant enregistrees par le backend dans `manuscripts.json`.

- Deployer `server.js`, `package.json` et `manuscripts.json` au meme niveau que `public_html` dans le dossier de l application Node.
- Installer les dependances avec `npm install`, puis lancer l application avec `npm start`.
- Regler `FRONTEND_URL` sur l URL publique du site, par exemple `https://bouddha.io`.
- Le processus Node doit pouvoir ecrire dans `manuscripts.json` et dans son dossier parent. Le fichier peut utiliser la permission `664` si le groupe du processus y a acces.

Un hebergement FTP statique seul ne peut pas enregistrer ou partager les nouvelles cartes entre visiteurs. Il faut une offre IONOS Node.js, ou un backend equivalent relie au domaine.

## 7) Verification apres mise en ligne

- Ouvrir https://bouddha.io
- Tester le menu mobile et desktop.
- Verifier qu il n y a aucune image casse.
- Verifier que le compteur de visites s affiche (ou fallback local si API indisponible).
- Forcer un rafraichissement cache navigateur (Cmd+Shift+R sur macOS).
- Ajouter une histoire test, verifier que sa carte apparait dans la chronique, puis ouvrir le site dans une seconde session pour confirmer que la carte est partagee.

## 8) En cas de page blanche ou style absent

- Confirmer que index.html est a la racine du domaine.
- Confirmer que assets est au meme niveau que index.html.
- Re-uploader [public_html/index.html](public_html/index.html), [public_html/assets/css/style.css](public_html/assets/css/style.css) et [public_html/assets/js/app.js](public_html/assets/js/app.js).
- Verifier dans le navigateur (onglet Reseau) qu il n y a pas d erreurs 404.

## 9) Regle d or arborescence

Toujours conserver cette base, sans niveau supplementaire:

/public_html/index.html
/public_html/assets/css/style.css
/public_html/assets/js/app.js
/public_html/assets/images/...
