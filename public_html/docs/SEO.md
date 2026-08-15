# Referencement naturel

## Configuration incluse

La page publique `index.html` contient :

- un titre et une meta description en francais ;
- une URL canonique et des balises `hreflang` ;
- les apercus Open Graph et Twitter ;
- des donnees structurees Schema.org pour `WebSite` et `Organization` ;
- une declaration `robots` favorable a l'indexation des images ;
- un favicon et une couleur de theme.

Les pages privees `admin.html`, `admin-login.html` et `reset-password.html` portent `noindex,nofollow` afin d'eviter leur apparition dans les resultats de recherche.

Le projet contient aussi :

- `robots.txt`, qui autorise l'accueil et bloque les parcours prives ;
- `sitemap.xml`, qui ne liste que la page publique indexable.

## Domaine a verifier avant publication

Les fichiers SEO utilisent `https://bouddhaandco.fr` comme URL publique. Si le domaine final est different, remplacer cette URL dans :

1. `index.html` : canonical, hreflang, Open Graph, Twitter et JSON-LD ;
2. `robots.txt` : directive `Sitemap` ;
3. `sitemap.xml` : balise `loc`.

Ne pas indexer un environnement de test tel que `localhost` ou une URL temporaire d'hebergement.

## Mise en ligne

1. Publier le site en HTTPS avec une redirection permanente HTTP vers HTTPS.
2. Choisir une seule version du domaine canonique, avec ou sans `www`, et rediriger l'autre version vers elle.
3. Verifier que `https://bouddhaandco.fr/robots.txt` et `https://bouddhaandco.fr/sitemap.xml` renvoient un statut HTTP `200`.
4. Ajouter le domaine a Google Search Console et soumettre le sitemap.
5. Utiliser l'inspection d'URL de Search Console pour demander l'indexation de l'accueil apres chaque mise a jour importante.

## Contenu a maintenir

Le referencement depend ensuite surtout de contenu original et regulier :

- conserver un seul `h1` clair sur la page publique ;
- rediger des resumes uniques pour chaque BD ;
- donner des titres explicites aux histoires et chapitres ;
- conserver des textes alternatifs descriptifs pour les nouvelles images ;
- publier les nouvelles BD sous une URL publique stable si elles doivent etre trouvees individuellement par les moteurs.

Les creations communautaires sont rendues dynamiquement sur l'accueil. Pour qu'une BD puisse etre durablement indexee comme page autonome, creer une page publique dediee avec son propre titre, sa propre description, son canonical et ses donnees structurees `CreativeWork`.

## Limites raisonnables

Les balises techniques facilitent l'exploration et l'affichage dans les resultats, mais aucun site ne peut garantir une position ou un score SEO de 100 %. Le classement depend aussi de la qualite du contenu, des liens externes, de l'historique du domaine, de la vitesse reelle du serveur et de la concurrence.