# Dons Stripe securises

## Principe de securite

Les coordonnees bancaires du compte qui recoit les dons ne doivent jamais etre saisies, stockees ou affichees par Bouddha & Co.

Elles sont renseignees uniquement dans le Dashboard Stripe. Stripe garde ces coordonnees privees et verse les fonds sur le compte bancaire configure. Le site envoie uniquement le montant, la devise, le moyen de paiement choisi et, lorsque necessaire, l'e-mail du donateur a son propre serveur.

Les numeros de carte sont saisis seulement sur Stripe Checkout, la page de paiement hebergee par Stripe. Le site ne voit ni le numero de carte, ni le CVC, ni les coordonnees bancaires du donateur ou du beneficiaire.

## Configuration Stripe

1. Creer et verifier un compte Stripe au nom de la personne ou structure qui recevra les dons.
2. Dans le Dashboard Stripe, ouvrir `Settings` puis `Payouts` et ajouter le compte bancaire de reception. Cette etape se fait dans Stripe, pas dans Bouddha & Co.
3. Dans `Settings` puis `Payment methods`, activer les cartes et les virements bancaires.
4. Pour la France, activer les virements bancaires EUR. Le site cree des instructions de virement Stripe avec un IBAN virtuel et une reference de rapprochement ; il ne montre pas tes coordonnées bancaires personnelles.
5. Dans `Settings` puis `Billing` puis `Customer portal`, activer le portail client et autoriser l'annulation des abonnements. Le site y redirige les donateurs recurrents apres leur paiement.
6. En mode test, recuperer la cle secrete `sk_test_...`. En mode reel, utiliser la cle `sk_live_...` uniquement apres les tests.
7. Copier `.env.example` vers `.env` et saisir les valeurs localement :

```env
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
SITE_URL=http://localhost:4173
PORT=4173
```

Ne pas envoyer ces cles dans le chat, ne pas les mettre dans Git et ne pas les utiliser dans le JavaScript du navigateur.

## Lancer localement

```sh
npm install
npm start
```

Le serveur Node sert le site et les endpoints de don sur le meme domaine. Ne pas utiliser `python3 -m http.server` pour tester des paiements : ce serveur ne connait pas l'API Stripe.

Pour recevoir les evenements Stripe en local, installer Stripe CLI puis lancer :

```sh
stripe listen --forward-to localhost:4173/api/stripe/webhook
```

Stripe CLI affiche un secret `whsec_...`; le copier uniquement dans `.env` sous `STRIPE_WEBHOOK_SECRET`, puis redemarrer `npm start`.

## Test de bout en bout avant le mode reel

Faire cet essai apres avoir renseigne une cle `sk_test_...`, jamais une cle live :

1. Lancer `npm start` et ouvrir `http://localhost:4173/`.
2. Ouvrir `Envoyer à Bouddha`, choisir `Ponctuel` et `Carte bancaire`, saisir un montant et continuer vers Stripe.
3. Sur Stripe Checkout en mode test, utiliser la carte officielle de test `4242 4242 4242 4242`, une date future et n'importe quel CVC valide.
4. Verifier le retour sur le site, puis verifier le paiement dans le Dashboard Stripe en mode test.
5. Refaire le test avec `Hebdomadaire`, puis `Mensuel` : la carte est le seul moyen propose, le consentement est obligatoire et Stripe cree un abonnement.
6. Apres le retour, utiliser `Gérer ou annuler mon don` et verifier que le portail client Stripe permet la gestion de l'abonnement.
7. Lancer Stripe CLI avec le webhook ci-dessous et verifier que le serveur recoit `checkout.session.completed`.
8. Tester le choix `Virement bancaire` en EUR pour un don ponctuel ; Stripe affiche les instructions de virement. Dans le Dashboard Stripe de test ou avec Stripe CLI, simuler le financement du solde client selon la documentation Stripe.
9. Verifier la reception de `checkout.session.async_payment_succeeded` avant de considerer le virement comme recu.

Ne passer en mode live qu'apres avoir verifie les deux moyens de paiement, le webhook HTTPS, le compte de versement et les informations legales du compte Stripe.

## Webhook obligatoire en production

Creer dans le Dashboard Stripe un endpoint HTTPS :

```text
https://ton-domaine.fr/api/stripe/webhook
```

Ecouter au minimum :

- `checkout.session.completed`
- `checkout.session.async_payment_succeeded`
- `invoice.paid`
- `invoice.payment_failed`
- `customer.subscription.updated`
- `customer.subscription.deleted`

Le second evenement est indispensable pour les virements bancaires, car ils sont confirmes plus tard. Les evenements `invoice` et `customer.subscription` permettent de suivre les dons recurrents. Le retour navigateur ne suffit pas pour certifier qu'un paiement est recu ou qu'un abonnement reste actif.

## Monnaies et moyens de paiement

| Moyen | Frequence | Devises dans le site | Comportement |
| --- | --- | --- |
| Carte bancaire | Ponctuel, hebdomadaire, mensuel | EUR, USD, GBP | Stripe Checkout cree un paiement ponctuel ou un abonnement. Les frequences recurrentes exigent un consentement explicite. |
| Virement bancaire | Ponctuel uniquement | EUR | Stripe affiche des instructions de virement et une reference personnelle. Le paiement est asynchrone. |

Le serveur rejette toute devise ou tout montant invalide. Les dons sont limites entre 1 et 100 000 unites monetaire par tentative, avec une limite de tentatives par adresse IP.

## Deploiement

1. Heberger le serveur Node derriere HTTPS avec `npm start`.
2. Definir `SITE_URL` sur l'URL publique HTTPS, par exemple `https://bouddhaandco.fr`.
3. Enregistrer `STRIPE_SECRET_KEY` et `STRIPE_WEBHOOK_SECRET` comme secrets de la plateforme d'hebergement.
4. Ne pas exposer le port Node directement sur Internet si la plateforme fournit un proxy HTTPS.
5. Tester une carte Stripe en mode test, puis un virement bancaire de test avant de passer en mode reel.
6. Verifier dans le Dashboard Stripe que les virements arrivent sur le compte de versement configure.

## Limites actuelles

Le webhook journalise les evenements de dons sans stocker de donnees de carte ou de banque. Pour une comptabilite complete, ajouter une base de donnees cote serveur qui enregistre uniquement les identifiants Stripe, statuts, montants, devises et horodatages necessaires.
