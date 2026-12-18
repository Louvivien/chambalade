# Contrôle quotidien J−30 (démo uniquement)

Worker indépendant de Pages. À 08:00 UTC (09:00 en hiver et 10:00 en été à Paris), il compte les dossiers de test arrivés à échéance selon la date de Paris. Les journaux n'affichent que la date et le nombre. Aucune route HTTP ni configuration Resend. Le Worker ne modifie aucun dossier et n'envoie aucun message.

- Tests : `node --test scripts/demo-reservation/solde-j30-recette.test.mjs` (Node 22.13+).
- Déploiement distinct, avec un accès Cloudflare autorisé pour le Worker et la base de démo : `npx wrangler deploy --config scripts/demo-reservation/wrangler.j30-recette.toml`. Ne pas remplacer la base de démo par celle de production.
- Après déploiement, vérifier les déclencheurs du Worker, puis le premier journal planifié. Les horaires Cloudflare sont en UTC et le déclencheur peut mettre jusqu'à 15 minutes à se propager. Aucune activation d'envoi client n'est incluse.
