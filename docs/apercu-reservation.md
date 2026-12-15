# Démo partagée de la réservation

Cette branche reprend le parcours de réservation sur mesure. L’aperçu est distinct de la vitrine et de Wix. Il n’envoie ni demande, ni e-mail, ni paiement et ne contient aucune donnée client.

- Tarifs, hébergements, repas et options : modifier `src/data/reservation.yaml`, puis régénérer avec `npm run config:generer`. Ne pas éditer les JSON générés à la main.
- Présentation client : `src/views/Reserver.astro`, `src/content/reserver/fr.md` et `src/scripts/reserver.ts`.
- Calcul du devis : `src/lib/reservation/devis.ts`. Paiement : acompte de 25 %, solde à demander manuellement à J−30.
- Données fictives et vue de gestion de la démo : `scripts/demo-reservation/`.

Depuis une branche de travail issue de `reservation-demo-partagee` : `npm ci`, `npm run check`, `npm test`, puis `npm run demo:reservation`. Le résultat statique est dans `.audit/reservation-demo`. Ne déployer que cette sortie pour l’aperçu. Ne pas déployer le dossier `functions`, ni utiliser de base de données, de compte PayPal ou de secrets.

À vérifier : une personne en dortoir à 35 € ; exemple à 200 € hors taxe avec 1 dîner et 2 pique-niques, acompte fictif à 50 €, solde de 150 € à J−30 ; simulation et vue de gestion sans envoi.

## Modifications rapides depuis Dot

- **Vitrine** (textes et photos des balades, du gîte ou du domaine) : dépôt `Louvivien/chambalade-vitrine`, branche de référence `vitrine-balades-et-sejours`. Ce site est statique et ne compile pas le moteur de réservation.
- **Réservation** (textes et tarifs) : dans ce dépôt, partir de la dernière `reservation-demo-partagee` et modifier seulement les champs concernés. Le prix affiché et le devis fictif utilisent la même grille YAML. La vue gestion est un exemple indépendant, pas une réservation issue du formulaire.
- Les modifications simples sont vérifiées avec `npm run demo:reservation`, puis visuellement sur l’aperçu de branche. Ce build ne génère que le formulaire et les ressources utiles à la démo, sans reconstruire la vitrine ni retraiter ses photos. Pour les règles, interactions ou le calcul, ajouter `npm run check` et `npm test`, et tester un séjour jusqu’à la confirmation fictive.
- Donner le lien d’aperçu Cloudflare dès que la modification y est visible. Après validation, mettre à jour uniquement la branche d’aperçu concernée. L’adresse commune reste https://vitrine-balades-et-sejours.chambalade-vitrine.pages.dev/ ; son bouton de réservation mène à la dernière démo validée. Ne pas modifier `main`, Wix, le domaine officiel, les données clients, ni les paiements.

### Vérifier rapidement la mise en ligne

Pour une petite modification de contenu, préparer une seule mise à jour de la branche concernée et ne pas attendre une seconde compilation si le même lien est déjà ouvert. Pour la réservation, `/revision.json` sur l’aperçu indique le commit effectivement déployé. Ce fichier n’est pas mis en cache et permet de confirmer qu’il s’agit de la bonne version avant de rendre le lien. Puis vérifier le texte modifié ou, pour un tarif, la carte et le devis fictif. La vitrine est statique et se déploie séparément ; ne pas relancer la réservation pour une modification qui ne touche que la vitrine.

La commande Cloudflare `bash publier.sh` (racine Cloudflare : `scripts/demo-reservation`) n’installe que les dépendances nécessaires pour fabriquer la démo ; les outils de test restent disponibles en développement avec `npm ci`. N’utiliser ni secret ni liaison de production.
