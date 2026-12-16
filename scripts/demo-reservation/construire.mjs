import { mkdir, readFile, readdir, writeFile, cp, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { load } from 'cheerio';
import { build } from 'vite';

const out = '.audit/reservation-demo';
const base = '.audit/reservation-base';
const here = new URL('./', import.meta.url);
const csp = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
await rm(base, { recursive: true, force: true });
await rm(out, { recursive: true, force: true });
execFileSync('npm', ['run', 'config:generer'], { stdio: 'inherit' });
execFileSync('npm', ['run', 'build', '--', '--config', 'scripts/demo-reservation/astro.config.mjs', '--outDir', base], { stdio: 'inherit', env: { ...process.env, PUBLIC_TURNSTILE_SITE_KEY: '', ASTRO_TELEMETRY_DISABLED: '1' } });
const $ = load(await readFile(base + '/reserver/index.html', 'utf8'));
if ($('#formulaire').length !== 1 || $('#reserver-donnees').length !== 1) throw Error('Formulaire source introuvable');
$('header.site-header, footer.site-footer, script[src^="https:"], link[rel="canonical"], link[rel="alternate"], meta[property^="og:"], meta[name="robots"], meta[name^="twitter:"]').remove();
const settings = JSON.parse($('#reserver-donnees').text());
settings.siteKey = 'demonstration-locale';
settings.sansDejeunerSurPlace = true;
settings.plafondsOptionsDemo = { courses_roybon: 30, courses_intermarche: 30, courses_superu: 1 };
Object.assign(settings.text.quote.lines, {
  courses_roybon: 'Livraison de courses ou de repas (Commerce de Roybon)',
  courses_intermarche: 'Livraison de courses ou de repas (Saint-Étienne-de-Saint-Geoirs ou Saint-Siméon-de-Bressieux)',
  bagages: 'Transfert de bagages',
});
settings.regles.premiereNuit = '2027-05-01';
settings.regles.sansLimiteAvenir = true;
settings.text.quote.roomNightUnits = { one: 'nuit', many: 'nuits' };
settings.text.quote.balanceDue = 'Solde demandé à J−30';
$('#reserver-donnees').text(JSON.stringify(settings).replaceAll('<', '\\u003c'));
$('.anti-robot').attr('hidden', '');
$('title').text('Chambalade · Démo réservation');
$('head').append('<meta name="robots" content="noindex,nofollow"><meta http-equiv="Content-Security-Policy" content="' + csp.replace(/; frame-ancestors 'none'/, '') + '"><link rel="stylesheet" href="/demo.css">');
$('h1#reserver-titre').before(await readFile(new URL('bandeau.html', here), 'utf8'));
$('#reserver-titre').text('Composer mon séjour');
$('#reserver-titre + div > p').first().text('Choisissez vos dates, votre chambre ou vos lits, puis vos repas et vos options. Le devis se met à jour à chaque choix.');
const libelleEnfants = $('label[for="enfants"]');
if (libelleEnfants.length !== 1 || $('#chevaux-aide').length !== 1) throw Error('Libellés voyageurs introuvables');
libelleEnfants.html('Enfants <small class="demo-age">(mineurs de moins de 18 ans)</small>');
$('#chevaux-aide').remove();
$('#chevaux').removeAttr('aria-describedby');
const petitDejeuner = $('#bloc-hebergement > p').filter((_, p) => $(p).text().trim() === settings.text.lodging.breakfast);
if (petitDejeuner.length !== 1) throw Error('Mention du petit-déjeuner introuvable');
petitDejeuner.append('<br>Les serviettes de toilette et de bain ne sont pas comprises, sauf en chambre 3.');
const introRepas = $('#bloc-repas > p.aide').first();
if (!introRepas.text().includes('nombre de portions')) throw Error('Introduction des repas introuvable');
introRepas.text('Indiquez le nombre de personnes pour chaque repas, à la date souhaitée. Signalez vos allergies en commentaire.');
const serviettes = $('label[for="option-serviettes"]');
const alimentCheval = $('label[for="option-aliment_cheval"]');
if (serviettes.length !== 1 || alimentCheval.length !== 1) throw Error('Options de séjour introuvables');
serviettes.text(serviettes.text().replace('Location de serviettes de bain', 'Location de serviettes de toilette et de bain').replace('/ serviette de bain', '/ serviette'));
$('#option-serviettes-aide').text('Serviettes de toilette et de bain déjà comprises en chambre 3.');
alimentCheval.after('<small class="aide" id="option-aliment_cheval-aide">Wafer complet ou Extra Light de chez CGP Horsefeed.</small>');
$('#option-aliment_cheval').attr('aria-describedby', 'option-aliment_cheval-aide');
$('#option-chiens-aide').text('Deux chiens maximum par chambre, aucun chien en dortoir.');
$('label[for="option-courses_roybon"]').text('Livraison de courses ou de repas (Commerce de Roybon) · gratuite');
$('label[for="option-courses_intermarche"]').text('Livraison de courses ou de repas (Saint-Étienne-de-Saint-Geoirs ou Saint-Siméon-de-Bressieux) · 10 € / livraison');
$('label[for="option-courses_superu"]').text('Transfert de bagages');
$('label[for="option-courses_superu"]').after('<small class="aide" id="option-bagages-aide">5 € de prise en charge + frais kilométriques. Précisez les lieux de transfert en commentaire.</small>');
$('#option-courses_superu').attr('aria-describedby', 'option-bagages-aide');
$('select[data-activite-id] option[value="bagages"]').remove();
$('#ajouter-activite').text('Ajouter une activité');
$('#dates-aide').text('Touchez ou cliquez sur votre jour d’arrivée, puis sur votre jour de départ.');
$('#enfants-aide').text('Dans cette démo, les enfants comptent dans le nombre de voyageurs.');
$('.opening').text('Disponibilités fictives à partir du 1er mai 2027.');
$('#confirmation-titre').text('Demande simulée');
$('#confirmation > p').slice(1).remove();
$('#confirmation > .reference-ligne').after('<p>La simulation est terminée. Rien n’a été transmis à Chambalade.</p><p>Aucune vraie date n’a été bloquée et aucun paiement n’a été effectué.</p>');
$('#envoyer').text('Simuler la demande');
$('#bloc-contact input, #bloc-contact textarea').attr('autocomplete','off');
$('#bloc-contact legend').text('Coordonnées fictives');
$('#bloc-contact a[href]').removeAttr('href');
$('#bloc-contact legend').after('<p>N’utilisez aucune donnée personnelle : des coordonnées fictives sont préremplies.</p>');
$('noscript .pending').remove();
const app = $('script[type="module"][src]').last();
if (!app.length) throw Error('Module du formulaire introuvable');
app.before('<script src="/demo.js"></script>');
await mkdir(out + '/vue-gestion', { recursive: true });
await mkdir(out + '/_astro', { recursive: true });
await writeFile(out + '/index.html', $.html());
for (const rel of ['equestre','hebergements','hebergements.css','favicon.svg']) await cp(base + '/' + rel, out + '/' + rel, { recursive: true, force: true });
for (const name of await readdir(base + '/_astro')) {
  if (/\.(css|js|woff2?)$/.test(name)) await cp(base + '/_astro/' + name, out + '/_astro/' + name);
}
for (const name of ['index.html','gestion.css']) await cp(new URL(name, here), out + '/vue-gestion/' + name);
await cp(new URL('demo.css', here), out + '/demo.css');
const bundles = await build({ configFile: false, publicDir: false, build: { write: false, minify: true, lib: { entry: 'scripts/demo-reservation/modele.ts', formats: ['iife'], name: 'ChambaladeDemo' } } });
const js = (Array.isArray(bundles) ? bundles : [bundles])[0].output.find(x => x.type === 'chunk');
if (!js) throw Error('Adaptateur de simulation absent');
await writeFile(out + '/demo.js', js.code);
await writeFile(out + '/_headers', '/*\n  Content-Security-Policy: ' + csp + '\n  X-Robots-Tag: noindex, nofollow\n  Referrer-Policy: no-referrer\n');
const revision = process.env.CF_PAGES_COMMIT_SHA;
if (/^[a-f0-9]{40}$/.test(revision ?? '')) {
  await writeFile(out + '/revision.json', JSON.stringify({ revision }) + '\n');
  await writeFile(out + '/_headers', '/revision.json\n  Cache-Control: no-store\n', { flag: 'a' });
}
console.log('Démo statique : ' + out);
