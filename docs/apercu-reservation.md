# Démo partagée de la réservation

Cette branche reprend le parcours de réservation sur mesure. L’aperçu est distinct de la vitrine et de Wix. Il n’envoie ni demande, ni e-mail, ni paiement et ne contient aucune donnée client.

- Tarifs, hébergements, repas et options : modifier `src/data/reservation.yaml`, puis régénérer avec `npm run config:generer`. Ne pas éditer les JSON générés à la main.
- Présentation client : `src/views/Reserver.astro`, `src/content/reserver/fr.md` et `src/scripts/reserver.ts`.
- Calcul du devis : `src/lib/reservation/devis.ts`. Paiement : acompte de 25 %, solde à demander manuellement à J−30.
- Données fictives et vue de gestion de la démo : `scripts/demo-reservation/`.

Depuis une branche de travail issue de `reservation-demo-partagee` : `npm ci`, `npm run check`, `npm test`, puis `npm run demo:reservation`. Le résultat statique est dans `.audit/reservation-demo`. Ne déployer que cette sortie pour l’aperçu. Ne pas déployer le dossier `functions`, ni utiliser de base de données, de compte PayPal ou de secrets.

À vérifier : une personne en dortoir à 35 € ; exemple à 200 € hors taxe avec 1 dîner et 2 pique-niques, acompte fictif à 50 €, solde de 150 € à J−30 ; simulation et vue de gestion sans envoi.
