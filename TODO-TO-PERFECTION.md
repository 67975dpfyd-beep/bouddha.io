# Checklist de perfectionnement Bouddha & Co

## ✅ Fait

- Suppression de l’ancien flux `character-lightbox` pour éviter le popup bloquant sur les personnages (références de lightbox supprimées du script principal).
- Remplacement du lien RIB par le libellé et les actions **« Envoyer à Bouddha »**.
- Ajout d’une logique de discussion Discord depuis les cartes personnage (ouverture directe du canal/bulle admin).
- Vérification de syntaxe JS via `npm run check` (serveur + scripts frontend et admin).
- Audit des références images du `index.html` (aucune ressource locale manquante hormis le cache-buster `?v=`).
- Mise en place de dimensions explicites sur les images statiques de la page d’accueil (`width`/`height`) pour réduire les sauts de layout.
- Mise en place d’un mode anti-lenteur visuel :
  - Détection `saveData`
  - Désactivation des effets souris/3D lorsque la préférence de motion est activée ou sur écran tactile/coarse.
- Fallback robuste des couvertures de chronique pour faible débit : remplacement par placeholder si chargement trop lent/échoué (timeout 9 s + gestion `error`).
- Réduction dynamique des particules d’ambiance selon la taille de l’écran pour limiter la charge CPU/GPU.
- Audit asset complet du dossier public_html (HTML/CSS + références `src`/`href`/`url()`) pour détecter toute ressource locale inexistante avant push.
- Ajout de tests automatisés de régression du DOM : IDs dupliqués, références ARIA/labels, IDs critiques et JSON-LD.

## 🔜 À faire (proprement, pour aller plus loin)

- Faire une passe d’audit visuel réel (mobile + desktop) pour confirmer l’absence de bloc noir/artefact en haut de page.
- Activer une surveillance des erreurs JS côté production (ex. logging simple + fallback gracieux des images de chroniques si résolution lente).
- Ajouter un manifeste de ressources (versionnage/manifest) si vous voulez un cache plus agressif et stable.
- Mettre en place la publication GitHub (repo privé `99%`) et la vérification CI/CD si vous confirmez l’authentification GitHub.
