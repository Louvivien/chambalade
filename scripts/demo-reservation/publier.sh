#!/usr/bin/env bash
# Cloudflare Pages — démo exclusivement statique. Aucun outil de test n'est nécessaire ici.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.."
npm ci --omit=dev --prefer-offline --no-audit --no-fund
npm run demo:reservation
sortie=scripts/demo-reservation/site-preview
rm -rf -- "$sortie"
cp -R .audit/reservation-demo "$sortie"
