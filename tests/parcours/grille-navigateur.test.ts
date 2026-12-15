import { resolve, extname, sep } from 'node:path';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { expect, it } from 'vitest';
import config from '../../src/generated/reservation.json';
import { parseReservationConfig } from '../../src/lib/reservation/config';
import { gererAdmin } from '../../src/lib/api/admin';
import { gererDevis } from '../../src/lib/api/devis';
import { gererDisponibilites } from '../../src/lib/api/disponibilites';
import { gererCreationDemande } from '../../src/lib/api/creation';
import { creerDeps } from '../api/aide';

// npm run build, puis CHAMBALADE_NAVIGATEUR=1 npm test -- tests/parcours
const essai = process.env.CHAMBALADE_NAVIGATEUR === '1' ? it : it.skip;
const dist = resolve('dist');
const mime: Record<string, string> = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };

for (const [locale, chemin, largeur] of [['fr', '/reserver/', 390], ['en', '/en/book/', 1200]] as const) {
  essai(`parcours ${locale} : navigateur, vrai devis, base de test, aucune opération externe`, async () => {
    const { db, deps } = creerDeps({
      config: parseReservationConfig(config),
      env: { TURNSTILE_SECRET: 'test-only', RATE_LIMIT_SALT: 'test-only', ENVIRONMENT: 'development', ACCESS_DEV_EMAIL: 'admin@example.invalid' },
      fetch: async () => Response.json({ success: true }),
    });
    const navigateur = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] });
    try {
      const page = await navigateur.newPage({ viewport: { width: largeur, height: 900 } });
      await page.clock.setFixedTime(new Date('2027-03-01T10:00:00Z'));
      const erreurs: string[] = [];
      page.on('pageerror', e => erreurs.push(e.message));
      await page.route('**/*', async route => {
        const r = route.request();
        const url = new URL(r.url());
        if (url.hostname === 'challenges.cloudflare.com') {
          return route.fulfill({ contentType: 'application/javascript', body: 'window.turnstile = { render(_, options) { options.callback("test"); return "sandbox"; }, reset() {} };' });
        }
        if (url.hostname !== 'chambalade.test' && url.hostname !== 'localhost') return route.abort();
        const req = new Request(r.url(), { method: r.method(), body: r.postData() ?? undefined,
          headers: { ...r.headers(), 'CF-Connecting-IP': '203.0.113.7' } });
        const handler = ({ '/api/devis': gererDevis, '/api/disponibilites': gererDisponibilites, '/api/demandes': gererCreationDemande } as const)[url.pathname as '/api/devis'];
        if (handler || url.pathname.startsWith('/api/admin/')) {
          const res = handler ? await handler(req, deps) : await gererAdmin(req, deps, url.pathname.slice('/api/admin/'.length).split('/'));
          return route.fulfill({ status: res.status, contentType: 'application/json', body: await res.text() });
        }
        const fichier = resolve(dist, '.' + url.pathname + (url.pathname.endsWith('/') ? 'index.html' : ''));
        if (!fichier.startsWith(dist + sep)) return route.abort();
        const body = await readFile(fichier).catch(() => null);
        return body ? route.fulfill({ body, contentType: mime[extname(fichier)] }) : route.fulfill({ status: 404 });
      });
      await page.goto('https://chambalade.test' + chemin);
      await page.locator('#formulaire').waitFor();
      await page.getByRole('button', { name: locale === 'fr' ? 'Mois suivant' : 'Next month', exact: true }).click();
      await page.locator('#calendrier [data-date="2027-04-09"]').click();
      await page.locator('#calendrier [data-date="2027-04-11"]').click();
      await page.locator('input[name="chambres"][value="chambre_3"]').check();
      await page.locator('#adultes').fill('2');
      await page.locator('#adultes').press('Tab');
      await page.locator('[data-repas="diners"][data-date="2027-04-09"]').fill('1');
      await page.locator('[data-repas="dejeuners"][data-date="2027-04-10"]').fill('2');
      await page.locator('#ajouter-activite').click();
      await page.locator('[data-activite-id]').selectOption('balade');
      await page.locator('[data-activite-date]').fill('2027-04-10');
      await page.locator('[data-activite-personnes]').fill('2');
      await page.locator('[data-activite-personnes]').press('Tab');
      await page.waitForFunction(() => /200/.test(document.querySelector('.devis-total')?.textContent ?? ''));
      expect(await page.locator('#devis-contenu').innerText()).toContain(locale === 'fr' ? 'Balade encadrée' : 'Guided trail ride');
      const debordements = await page.evaluate(() => [...document.querySelectorAll('body *')]
        .map(e => ({ tag: e.tagName, id: e.id, classe: e.getAttribute('class'), droite: Math.round(e.getBoundingClientRect().right) }))
        .filter(e => e.droite > innerWidth + 1).sort((a, b) => b.droite - a.droite).slice(0, 12));
      expect(await page.evaluate(() => document.documentElement.scrollWidth), JSON.stringify(debordements)).toBe(largeur);

      await page.locator('#nom').fill('Local');
      await page.locator('#prenom').fill('Test');
      await page.locator('#email').fill('local@example.invalid');
      await page.locator('#consentement').check();
      await page.locator('#envoyer').click();
      await page.locator('#confirmation').waitFor();
      const dossier = db.sqlite.prepare('SELECT choix, statut, langue FROM demandes').get()!;
      expect(dossier).toMatchObject({ statut: 'en_attente', langue: locale });
      expect(JSON.parse(String(dossier.choix))).toMatchObject({
        diners: [{ date: '2027-04-09', personnes: 1 }],
        dejeuners: [{ date: '2027-04-10', personnes: 2 }],
        activites: [{ id: 'balade', date: '2027-04-10', personnes: 2 }],
      });
      if (locale === 'fr') {
        // Même demande, maintenant ouverte dans le vrai formulaire d’administration local.
        await page.goto('http://localhost/admin/#demande-1');
        await page.getByRole('button', { name: 'Accepter', exact: true }).click();
        await page.getByLabel('Total définitif convenu (€)').fill('200');
        await page.getByRole('button', { name: 'Confirmer', exact: true }).click();
        await page.getByText('Total 200 €', { exact: false }).waitFor();
        await page.getByRole('button', { name: 'Marquer l’acompte reçu', exact: true }).click();
        await page.getByLabel('Acompte déjà reçu (€)').fill('49');
        await page.getByRole('button', { name: 'Confirmer', exact: true }).click();
        await page.getByText('Vérifiez le montant exact reçu.').waitFor();
        await page.getByLabel('Acompte déjà reçu (€)').fill('50');
        await page.getByRole('button', { name: 'Confirmer', exact: true }).click();
        await page.getByText('Suivi manuel du solde', { exact: true }).waitFor();
        await page.getByLabel('Date réelle de l’annulation').fill('2027-03-25');
        await page.getByText(/Estimation à vérifier.*25.*50 % de l’acompte/).waitFor();
        expect(db.sqlite.prepare("SELECT statut, acompte_cents FROM demandes WHERE id = 1").get()).toMatchObject({ statut: 'confirmee', acompte_cents: 5000 });
      }
      expect(erreurs).toEqual([]);
    } finally { await navigateur.close(); }
  }, 25000);
}
