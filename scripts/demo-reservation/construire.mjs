import { reglesRecette } from './politique-recette.mjs';
import { mkdir, readFile, readdir, writeFile, cp, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { load } from 'cheerio';
import { build } from 'vite';
import { activites as catalogue } from '../../src/lib/reservation/catalogue.ts';
import { notificationsRecette } from './notifications-recette.mjs';

const out = '.audit/reservation-demo';
const base = '.audit/reservation-base';
const here = new URL('./', import.meta.url);
const { forfaitGiteCents, activitesDemo } = JSON.parse(await readFile(new URL('tarifs-demo.json', here), 'utf8'));
const catalogueRetire = ['trec_weekend', 'trec_journee', 'initiation_carriere', 'initiation_balade', 'balade', 'rando_journee'];
const estimationsActivites = [...Object.entries(activitesDemo).filter(([,item]) => item.unit !== 'session').map(([id]) => id), 'carriere', 'ptv'];
const prixForfaitGite = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(forfaitGiteCents / 100);
const csp = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://vitrine-balades-et-sejours.chambalade-vitrine.pages.dev/assets/poney-famille-2.webp; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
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
settings.plafondsOptionsDemo = { chiens: 6, courses_roybon: 1, courses_intermarche: 1, courses_superu: 1 };
Object.assign(settings.text.quote.lines, {
  courses_roybon: 'Livraison de courses ou de repas (Commerces de Roybon)',
  courses_intermarche: 'Livraison de courses ou de repas (Saint-Étienne-de-Saint-Geoirs ou Saint-Siméon-de-Bressieux)',
  bagages: 'Transfert de bagages',
  cheval: 'Cheval en paddock, foin compris',
  serviettes: 'Location de serviettes',
  taxe_sejour: 'Taxe de séjour estimée',
  forfait_resident: 'Forfait gîte : accès carrière et PTV',
});
settings.regles.premiereNuit = '2027-05-01';
settings.regles.sansLimiteAvenir = true;
settings.regles.chevalSurDemande = false;
settings.text.submit.label = 'Continuer vers le paiement';
settings.text.quote.dormNightUnits = { bed: 'lit', beds: 'lits', night: 'nuit', nights: 'nuits' };
settings.text.quote.extraQuantityUnits = { serviettes: { one: 'serviette', many: 'serviettes' }, aliment_cheval: { one: 'repas', many: 'repas' } };
settings.text.quote.taxSummaryOnly = true;
settings.text.quote.roomNightUnits = { one: 'nuit', many: 'nuits' };
settings.text.quote.deliveryPendingUnit = 'par livraison';
settings.text.quote.luggagePendingDetail = '5 € par trajet + 1,60 € par kilomètre. Prix au trajet, pas au bagage.';
settings.text.quote.giteEstimate = true;
settings.text.quote.horseNightUnits = { horse: 'cheval', horses: 'chevaux', night: 'nuit', nights: 'nuits' };
settings.text.quote.dogNightUnits = { dog: 'chien', dogs: 'chiens', night: 'nuit', nights: 'nuits' };
settings.activitesDemo = activitesDemo;
settings.activitesSansDate = ['forfait_resident'];
settings.text.quote.groupLabels = { stay: 'Séjour', lodging: 'Hébergement', meals: 'Repas', options: 'Options du séjour', activities: 'Activités proposées', activityIds: Object.keys(activitesDemo) };
settings.text.quote.lines.pique_nique = 'Pique-nique';
settings.text.quote.activityEstimateIds = estimationsActivites;
for (const [id, item] of Object.entries(activitesDemo)) settings.text.quote.lines[id] = item.label;
settings.text.quote.balanceDue = 'Solde de 50 %{amount} : un lien de paiement vous sera envoyé par e-mail le {date} (30 jours avant votre arrivée).';
settings.text.quote.deposit = 'À régler à la réservation';
$('#reserver-donnees').text(JSON.stringify(settings).replaceAll('<', '\\u003c'));
$('.anti-robot').attr('hidden', '');
$('title').text('Réservation · Chambalade');
$('head').append('<meta name="robots" content="noindex,nofollow"><meta http-equiv="Content-Security-Policy" content="' + csp.replace(/; frame-ancestors 'none'/, '') + '"><link rel="stylesheet" href="/demo.css">');
$('h1#reserver-titre').before(await readFile(new URL('bandeau.html', here), 'utf8'));
$('#reserver-titre').text('Réservation');
$('#reserver-titre + div > p').first().text('Choisissez vos dates, votre chambre ou vos lits, puis vos repas, vos options et vos activités. Le devis se met à jour à chaque choix.');
const libelleEnfants = $('label[for="enfants"]');
if (libelleEnfants.length !== 1 || $('#chevaux-aide').length !== 1) throw Error('Libellés voyageurs introuvables');
libelleEnfants.html('Enfants <small class="demo-age">(mineurs de moins de 18 ans)</small>');
$('#chevaux-aide').remove();
$('#chevaux').removeAttr('aria-describedby');
const petitDejeuner = $('#bloc-hebergement > p').filter((_, p) => $(p).text().trim() === settings.text.lodging.breakfast);
if (petitDejeuner.length !== 1) throw Error('Mention du petit-déjeuner introuvable');
petitDejeuner.append('<br>Les serviettes de toilette et de bain ne sont pas comprises.<br>Les chambres sont équipées chacune d’un ventilateur de plafond. Le dortoir est climatisé.');
const introRepas = $('#bloc-repas > p.aide').first();
if (!introRepas.text().includes('nombre de portions')) throw Error('Introduction des repas introuvable');
introRepas.text('Réservez vos repas au gîte. Indiquez le nombre de personnes pour chaque repas à la date souhaitée. Signalez vos allergies en commentaire.');
const serviettes = $('label[for="option-serviettes"]');
const alimentCheval = $('label[for="option-aliment_cheval"]');
if (serviettes.length !== 1 || alimentCheval.length !== 1) throw Error('Options de séjour introuvables');
serviettes.html('Location de serviettes<br><small class="aide demo-option-consigne">2 € par serviette.<br>Serviettes de toilette et/ou de bain.<br>Sélectionnez le nombre de serviettes demandées :</small>');
$('#option-serviettes-aide').remove();
$('#option-serviettes').removeAttr('aria-describedby');
const chambre3 = $('#fiche-chambre_privee-info');
if (!chambre3.text().includes(', serviettes fournies.')) throw Error('Descriptif de chambre 3 introuvable');
chambre3.text(chambre3.text().replace(', serviettes fournies.', '.'));
alimentCheval.text('Aliments complémentaires pour cheval');
alimentCheval.after('<small class="aide" id="option-aliment_cheval-aide">5 € par repas.<br>Wafer complet ou Extra Light de chez CGP Horsefeed.<br>Nombre de repas demandés :</small>');
$('#option-aliment_cheval').attr('aria-describedby', 'option-aliment_cheval-aide');
const chien = $('#option-chiens');
const champChien = chien.closest('.champ');
const grilleVoyageurs = $('#bloc-groupe .nombres');
const noteChien = $('#option-chiens-aide');
const libelleChien = champChien.find('label');
if (chien.length !== 1 || champChien.length !== 1 || grilleVoyageurs.length !== 1 || noteChien.length !== 1 || libelleChien.length !== 1) throw Error('Champ chiens introuvable');
const tarifChien = libelleChien.text().split('·').at(-1)?.trim();
if (!tarifChien?.includes('€')) throw Error('Tarif chiens introuvable');
libelleChien.text('Chiens');
noteChien.text(tarifChien.replace(/\s*\/\s*chien\s*\/\s*nuit/i, ' par chien et par nuit') + '. Deux chiens maximum par chambre, aucun chien en dortoir. Attention, des poules sont en liberté sur le site et nous avons des chiens.');
grilleVoyageurs.append(champChien);
const autresOptions = $('<fieldset class="demo-autres-options" aria-describedby="demo-autres-options-aide"><legend><strong>Autres options</strong></legend><p class="aide" id="demo-autres-options-aide">Sélectionnez les options demandées et précisez votre demande en commentaire.</p></fieldset>');
const demandesOptions = {
  courses_roybon: 'Livraison de courses ou de repas depuis les commerces de Roybon (gratuit)',
  courses_intermarche: 'Livraison de courses ou de repas depuis les commerces de Saint-Étienne-de-Saint-Geoirs et Saint-Siméon-de-Bressieux (10 € par livraison)',
  courses_superu: 'Transfert de bagages (5 € par trajet + 1,60 € par kilomètre. Prix au trajet, pas au bagage)',
};
for (const [id, libelle] of Object.entries(demandesOptions)) {
  const input = $('#option-' + id);
  if (input.length !== 1) throw Error('Option de livraison ou transfert introuvable : ' + id);
  input.closest('.champ').remove();
  input.attr({ type: 'checkbox', value: '1' }).removeAttr('min max inputmode aria-describedby');
  autresOptions.append($('<label class="case">').append(input, $('<span>').text(libelle)));
}
$('#bloc-options > .extra-grid').after(autresOptions);
$('select[data-activite-id] option[value="bagages"]').remove();
for (const id of catalogueRetire) {
  $('[data-choisir-activite="' + id + '"]').closest('.equestre-carte').remove();
  $('select[data-activite-id] option[value="' + id + '"]').remove();
}
const forfaitGite = 'Forfait gîte : accès carrière et PTV';
const carteForfait = $('[data-choisir-activite="forfait_resident"]').closest('.equestre-carte').find('h3');
const optionForfait = $('select[data-activite-id] option[value="forfait_resident"]');
if (carteForfait.length !== 1 || optionForfait.length !== 1 || !optionForfait.text().includes('Forfait résident · carrière et PTV')) throw Error('Forfait gîte introuvable');
carteForfait.text(forfaitGite);
optionForfait.text(`${forfaitGite} · ${prixForfaitGite} / cavalier / séjour`);
carteForfait.next('p').text(`${prixForfaitGite} / cavalier / séjour`).after($('<p>').text('Accès aux installations pendant votre séjour, sans privatisation.'));
const introActivites = $('#bloc-activites > p.aide').first();
if (!introActivites.text().includes('faites défiler les photos')) throw Error('Introduction des activités introuvable');
introActivites.text('Faites défiler les photos pour découvrir les activités proposées.');
$('#bloc-activites > legend').text('Activités proposées');
$('#equestre-cartes').attr('aria-label', 'Catalogue des activités proposées');
$('#activites-aide').text('Choisissez vos dates de séjour, puis une activité et le nombre de participants. Indiquez une date pour les activités qui en nécessitent une.');
$('#bloc-activites .equestre-carte').first().before(carteForfait.closest('.equestre-carte'));
$('select[data-activite-id]').prepend(optionForfait);
const illustrationTrottinette = '<svg viewBox="0 0 160 96" width="160" height="96" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><circle cx="39" cy="74" r="11"/><circle cx="119" cy="74" r="11"/><path d="M39 74h70l-8-53h13m-13 0h-9M57 66h46"/><path d="m68 29-9 13h10l-6 12 16-17H68l5-8"/></svg>';
function ajouterCartesCatalogue(html, langue) {
  const fr = langue === 'fr';
  for (const [id, item] of Object.entries(activitesDemo)) {
    const prix = new Intl.NumberFormat(fr ? 'fr-FR' : 'en-GB', {style:'currency',currency:'EUR',maximumFractionDigits:0}).format(item.cents / 100);
    const nom = fr ? item.label : item.en;
    const unite = item.unit === 'session' ? (fr ? ' / heure' : ' / hour') : (fr ? ' / personne' : ' / person');
    const visuel = item.photoUrl ? html('<img loading="lazy" decoding="async" width="1200" height="800">').attr({src:item.photoUrl,alt:fr?'Trois enfants à poney accompagnés par des adultes':'Three children riding ponies accompanied by adults'}) : item.photo ? html('<img loading="lazy" decoding="async" width="720" height="432" alt="">').attr('src', '/equestre/'+item.photo+'.webp') :
      html('<div class="demo-trottinette-visuel" aria-hidden="true">').html(id.startsWith('trottinette_') ? illustrationTrottinette : '<span>🐴</span>');
    const fiche = html('<li class="equestre-carte">').append(visuel,
      html('<div>').append(html('<h3>').text(nom), (fr ? item.descriptionFr : item.descriptionEn) ? html('<p>').text(fr ? item.descriptionFr : item.descriptionEn) : '', html('<p>').text(prix + unite),
        html('<button type="button" class="lien" aria-describedby="activites-aide">').attr('data-choisir-activite', id).text(fr ? 'Réserver cette activité' : 'Request this activity')));
    html('#equestre-cartes').append(fiche);
    html('select[data-activite-id]').append(html('<option>').attr('value',id).text(nom + ' · ' + prix + unite));
  }
  // Regrouper les deux formules PTV dans les cartes et le menu.
  const locationPtv = html('[data-choisir-activite="ptv"]').closest('.equestre-carte');
  const coursPtv = html('[data-choisir-activite="ptv_coache"]').closest('.equestre-carte');
  locationPtv.after(coursPtv);
  html('select[data-activite-id] option[value="ptv"]').after(html('select[data-activite-id] option[value="ptv_coache"]'));
}
ajouterCartesCatalogue($, 'fr');
$('#ajouter-activite').text('Ajouter une activité');
$('#dates-aide').text('Touchez ou cliquez sur votre jour d’arrivée, puis sur votre jour de départ.');
$('#enfants-aide').text('Les enfants comptent dans le nombre de voyageurs.');
const champChevaux = $('#chevaux').closest('.champ');
const optionGrille = $('#bloc-options > .extra-grid');
const champAliment = alimentCheval.closest('.champ');
const champServiettes = serviettes.closest('.champ');
if ([champChevaux, champChien, champAliment, champServiettes, optionGrille].some(c => c.length !== 1)) throw Error('Cartes options introuvables');
$('#chevaux').attr('aria-describedby', 'chevaux-aide');
champChevaux.find('label').after('<small class="aide" id="chevaux-aide">10 € par cheval et par nuit, paddock et foin compris.<br>Si vous venez avec un cheval entier, précisez-le en commentaire.</small>');
champChien.find('label').after(noteChien);
optionGrille.addClass('demo-options-champs').append(champChevaux, champChien, champAliment, champServiettes);
$('#chevaux-aide').after('<label class="aide demo-quantite" for="chevaux">Nombre de chevaux :</label>');
$('#option-chiens-aide').after('<label class="aide demo-quantite" for="option-chiens">Nombre de chiens :</label>');
if ($('#bloc-options #option-chiens-aide').length !== 1 || $('#bloc-options #chevaux-aide').length !== 1) throw Error('Notes animaux absentes des options');
$('.hero .opening').text('Ouverture le 1er mai 2027');
$('#confirmation-titre').text('Demande simulée');
$('#confirmation > p').slice(1).remove();
$('#confirmation > .reference-ligne').after('<p>La simulation est terminée. Rien n’a été transmis à Chambalade.</p><p>Aucune vraie date n’a été bloquée et aucun paiement n’a été effectué.</p>');
$('#envoyer').text('Continuer vers le paiement');
const htmlRegles=(langue,titre,regles)=>'<section class="bloc" aria-label="'+titre+'"><strong>'+titre+'</strong><ul>'+reglesRecette[langue][regles].map(texte=>'<li>'+texte+'</li>').join('')+'</ul></section>';
$('#envoyer').before(htmlRegles('fr','Conditions de réservation','paiement'),htmlRegles('fr','Conditions d’annulation','annulation'));
$('#bloc-contact input, #bloc-contact textarea').attr('autocomplete','off');
$('#bloc-contact legend').text('Vos coordonnées');
$('#bloc-contact label[for="nom"]').text('Nom');
$('#bloc-contact label[for="prenom"]').text('Prénom');
$('#bloc-contact label[for="message"]').text('Commentaire');
$('#bloc-contact label[for="email"]').text('Adresse e-mail');
$('#bloc-contact label[for="telephone"]').text('Téléphone (facultatif)');
$('#bloc-contact #email').attr('placeholder','Votre adresse e-mail');
$('#bloc-contact #telephone').attr('placeholder','Votre numéro de téléphone');
$('#bloc-contact').attr('data-demo-sans-verification', 'true');
$('#bloc-contact #consentement').closest('label').remove();
$('#bloc-contact #consentement-aide').text('La confirmation sera envoyée à cette adresse après le paiement.');
$('#bloc-contact #message').attr('maxlength','350');
$('#bloc-contact #message').attr('placeholder', 'Par exemple : arrivée prévue vers 17 h.').removeAttr('aria-describedby');
$('#bloc-contact #message-aide').remove();
$('#bloc-contact a[href]').removeAttr('href');
$('noscript .pending').remove();
const app = $('script[type="module"][src]').last();
if (!app.length) throw Error('Module du formulaire introuvable');
const parcours = $('<fieldset class="bloc demo-parcours"><legend>Que souhaitez-vous réserver ?</legend><div class="demo-parcours-choix"></div></fieldset>');
for (const [mode, nom] of [['gite', 'Gîte'], ['activites', 'Activités'], ['les-deux', 'Les deux']]) {
  parcours.find('.demo-parcours-choix').append($('<label>').append(
    $('<input type="radio" name="type-reservation">').attr({value:mode,'aria-controls':mode === 'activites' ? 'demo-activites-seules' : 'formulaire'}),
    $('<span>').text(nom)));
}
const champsCreneaux = (fr) => fr
  ? '<label class="champ" hidden>Heure de début souhaitée (1 h)<input type="time" data-activite-heure disabled></label><label class="champ" hidden>Demi-journée souhaitée<select data-activite-demi-journee disabled><option value="">Choisir un créneau</option><option value="matin">Matin</option><option value="apres-midi">Après-midi</option></select></label>'
  : '<label class="champ" hidden>Preferred start time (1 hour)<input type="time" data-activite-heure disabled></label><label class="champ" hidden>Preferred half-day<select data-activite-demi-journee disabled><option value="">Choose a time slot</option><option value="matin">Morning</option><option value="apres-midi">Afternoon</option></select></label>';
function ajouterCreneauxSejour(html, fr) {
  const modele = html('#modele-activite');
  const fragment = load(modele.html(), null, false);
  const date = fragment('[data-activite-date]').closest('label');
  if(date.length !== 1) throw Error('Date d’activité introuvable');
  date.after(champsCreneaux(fr));
  modele.html(fragment.html());
}
ajouterCreneauxSejour($, true);
const journee = $('<form id="demo-activites-seules" class="bloc" hidden><h2>Choisir une activité</h2><p class="aide">Indiquez votre date et le nombre de participants. Cette démo ne transmet aucune réservation.</p><div class="extra-grid"><label class="champ">Activité<select required><option value="">Choisir une activité</option></select></label><label class="champ">Date souhaitée<input type="date" required></label><label class="champ">Participants<input type="number" min="1" max="30" value="1" required></label></div><button type="submit" class="button">Voir le récapitulatif</button><output hidden></output></form>');
journee.find('input[type="date"]').closest('label').after(champsCreneaux(true));
journee.find('p.aide').text('Indiquez votre date, votre créneau si nécessaire et le nombre de participants. Cette démo ne transmet aucune réservation.');
$('#equestre-cartes [data-choisir-activite]').each((_, node) => {
  const bouton = $(node);
  const id = bouton.attr('data-choisir-activite');
  if (id === 'forfait_resident') return;
  const fiche = activitesDemo[id] ?? catalogue[id];
  const nom = fiche?.label ?? fiche?.fr ?? bouton.closest('li').find('h3').text().trim();
  const estimation = !fiche?.unit || ['person','rider_hour','rider_half_day'].includes(fiche.unit) ? fiche?.cents : null;
  const tarif = bouton.prev('p').text().trim();
  // Une demande de location représente un créneau d’une heure ou une demi-journée. Ne pas multiplier une séance coachée facturée à l’heure par les participants.
  journee.find('select').first().append($('<option>').attr({value:id,'data-nom':nom,'data-max':fiche?.max ?? 30,'data-tarif':tarif,
    ...(Number.isInteger(estimation) ? {'data-cents':estimation} : {})}).text(nom));
});
$('#bloc-activites .equestre-nav').remove();
$('#equestre-cartes [data-choisir-activite]').text('Réserver cette activité');
const cartesJournee = $('#equestre-cartes').clone().removeAttr('id');
cartesJournee.find('[data-choisir-activite="forfait_resident"]').closest('li').remove();
cartesJournee.find('[data-choisir-activite]').each((_, node) => {
  const bouton = $(node);
  bouton.attr('data-activite-seule', bouton.attr('data-choisir-activite')).removeAttr('data-choisir-activite aria-describedby');
});
journee.find('.extra-grid').before(cartesJournee);
$('html').attr('data-demo-parcours','');
const noteParcours = $('<p class="aide" id="demo-parcours-aide">Choisissez ce que vous souhaitez réserver pour afficher uniquement les étapes utiles.</p>');
parcours.attr('aria-describedby', 'demo-parcours-aide').find('legend').after(noteParcours);
$('#reserver-titre + div > p').first().remove();
const titreParcours = $('#reserver-titre').remove();
$('.hero').removeAttr('aria-labelledby');
$('head').append('<style>html[data-demo-parcours] .hero{padding-block:.75rem!important;gap:.3rem!important}html[data-demo-parcours] .hero p{margin-block:.2rem}html[data-demo-parcours] .reserver{padding-block-start:clamp(.7rem,2vw,1.15rem)}.reserver>.demo-parcours{padding-block-start:.85rem;gap:.7rem}.reserver>h1.demo-parcours-titre{grid-column:1/-1;margin:clamp(1.8rem,4vw,2.75rem) 0 clamp(1.25rem,3vw,1.9rem);max-width:none;white-space:nowrap;font-size:clamp(1.45rem,6vw,3rem);line-height:1.16}.reserver>#demo-activites-seules{gap:1rem}html[data-demo-parcours] .hero .opening{margin:.2rem 0}html[data-demo-parcours=""] .demo-parcours-titre{display:none}</style>');
journee.attr('aria-labelledby','reserver-titre').find('h2').remove();
$('#formulaire').before(parcours, titreParcours.addClass('demo-parcours-titre'), journee);
app.before('<script src="/demo.js"></script><script defer src="/choix-parcours.js"></script>');
await mkdir(out + '/_astro', { recursive: true });
await mkdir(out + '/stripe-form-source', {recursive:true});
await writeFile(out + '/stripe-form-source/index.html', $.html());
// L’aperçu autonome ne dépend ni de Stripe ni du stock de la recette.
$('html').attr('data-quote-preview','fr');
$('.hero > div').append('<p class="aide">Aperçu interactif : dates fictives et estimation uniquement, sans envoi ni paiement.</p>');
$('#bloc-contact, #envoyer').attr('hidden','');
await mkdir(out + '/essai-reservation', {recursive:true});
await writeFile(out + '/essai-reservation/index.html', $.html());

const en = load(await readFile(base + '/en/reserver/index.html', 'utf8'));
if (en('#formulaire').length !== 1 || en('#reserver-donnees').length !== 1) throw Error('English booking source missing');
en('header.site-header, footer.site-footer, script[src^="https:"], link[rel="canonical"], link[rel="alternate"], meta[property^="og:"], meta[name="robots"], meta[name^="twitter:"]').remove();
en('title').text('Plan your stay | Chambalade');
en('head').append('<meta name="robots" content="noindex,nofollow"><meta http-equiv="Content-Security-Policy" content="' + csp.replace(/; frame-ancestors 'none'/, '') + '"><link rel="stylesheet" href="/demo.css">');
en('.anti-robot').attr('hidden', '');
en('#reserver-titre').before('<p><a href="https://vitrine-balades-et-sejours.chambalade-vitrine.pages.dev/en/">Back to Chambalade</a> · <a href="https://chambalade-reservation-demo.pages.dev/recette-stripe/" lang="fr" hreflang="fr">Version française</a></p><p class="aide">English preview. You can try the estimate below, but live availability and payment are not available here. <a href="/en/booking-review.html">Preview the payment and confirmation screens</a>.</p>');
en('#reserver-titre').text('Plan your stay');
en('#reserver-titre + div > p').first().text('Choose your dates, accommodation, meals and activities. Your estimate updates as you make changes.');
en('.opening').text('Stays from 1 May 2027.');
en('#fiche-chambre_privee-info').text('One double bed for two guests. Private bathroom and toilet.');
en('#bloc-hebergement > p').filter((_, p) => en(p).text().trim() === JSON.parse(en('#reserver-donnees').text()).text.lodging.breakfast).append('<br>Towels are not included. The rooms have ceiling fans and the dormitory is air-conditioned.');
en('label[for="option-serviettes"]').text('Towel hire · €2 per towel');
en('#option-serviettes-aide').text('Choose how many hand or bath towels you need.');
en('label[for="option-aliment_cheval"]').text('Supplementary horse feed · €5 per meal');
en('label[for="chevaux"]').append('<small class="aide"> €10 per horse per night, including paddock and hay. If you are bringing a stallion, please tell us in the comments.</small>');
en('#chevaux-aide').remove();
en('#chevaux').removeAttr('aria-describedby');
const englishOptions={courses_roybon:'Grocery or meal delivery from Roybon shops (free delivery)',courses_intermarche:'Grocery or meal delivery from Saint-Étienne-de-Saint-Geoirs or Saint-Siméon-de-Bressieux (€10 per delivery)',courses_superu:'Luggage transfer (€5 per trip plus €1.60 per kilometre)'};
for(const [id,label] of Object.entries(englishOptions)){
  en('label[for="option-'+id+'"]').text(label);
  en('#option-'+id).attr({type:'checkbox',value:'1'}).removeAttr('min max inputmode');
}
for (const id of ['trec_weekend','trec_journee']) {
  en('[data-choisir-activite="'+id+'"]').closest('.equestre-carte').remove();
  en('select[data-activite-id] option[value="'+id+'"]').remove();
}
en('select[data-activite-id] option[value="bagages"]').remove();
ajouterCreneauxSejour(en, false);
ajouterCartesCatalogue(en, 'en');
const forfaitGiteEn = 'Guest package: access to the riding arena and PTV';
const carteForfaitEn = en('[data-choisir-activite="forfait_resident"]').closest('.equestre-carte').find('h3');
const optionForfaitEn = en('select[data-activite-id] option[value="forfait_resident"]');
carteForfaitEn.text(forfaitGiteEn);
optionForfaitEn.text(`${forfaitGiteEn} · €${forfaitGiteCents / 100} / rider / stay`);
carteForfaitEn.next('p').text(`€${forfaitGiteCents / 100} / rider / stay`).after(en('<p>').text('Shared access to the facilities throughout your stay, not private hire.'));
en('#bloc-contact input, #bloc-contact textarea').attr('autocomplete','off');
en('#bloc-contact').attr('data-demo-sans-verification', 'true');
en('#bloc-contact #consentement').closest('label').remove();
en('#bloc-contact #consentement-aide').text('Your booking confirmation will be sent to this address after payment.');
en('#envoyer').text('Continue to payment').attr('hidden','').before(htmlRegles('en','Payment terms','paiement'),htmlRegles('en','Cancellation terms','annulation'));
const enSettings = JSON.parse(en('#reserver-donnees').text());
enSettings.text.quote.deposit = 'Due at booking';
Object.assign(enSettings, {siteKey:'demonstration-locale',sansDejeunerSurPlace:true,plafondsOptionsDemo:settings.plafondsOptionsDemo,activitesDemo:settings.activitesDemo,activitesSansDate:settings.activitesSansDate});
Object.assign(enSettings.regles, settings.regles);
Object.assign(enSettings.text.quote, {
 dormNightUnits:{bed:'bed',beds:'beds',night:'night',nights:'nights'}, roomNightUnits:{one:'night',many:'nights'},
 extraQuantityUnits:{serviettes:{one:'towel',many:'towels'},aliment_cheval:{one:'meal',many:'meals'}},
 taxSummaryOnly:true,
 horseNightUnits:{horse:'horse',horses:'horses',night:'night',nights:'nights'},
 dogNightUnits:{dog:'dog',dogs:'dogs',night:'night',nights:'nights'},
 deliveryPendingUnit:'per delivery', luggagePendingDetail:'€5 per trip plus €1.60 per kilometre, regardless of the number of bags.',
 giteEstimate:true, balanceDue:'We’ll email you a link to pay the balance 30 days before arrival. Payment is due on {date}. There is no automatic charge.',
 groupLabels:{stay:'Stay',lodging:'Accommodation',meals:'Meals',options:'Extras',activities:'Activities',activityIds:Object.keys(activitesDemo)},
 activityEstimateIds:estimationsActivites
});
Object.assign(enSettings.text.quote.lines,{courses_roybon:'Roybon grocery or meal delivery',courses_intermarche:'Grocery or meal delivery from nearby towns',bagages:'Luggage transfer',cheval:'Horse paddock, hay included',serviettes:'Towel hire',taxe_sejour:'Estimated visitor tax',forfait_resident:'Guest package: access to the riding arena and PTV'});
for (const [id, item] of Object.entries(activitesDemo)) enSettings.text.quote.lines[id] = item.en;
en('#reserver-donnees').text(JSON.stringify(enSettings).replaceAll('<','\\u003c'));
en('html').attr('data-quote-preview','en');
en('script[type="module"][src]').last().before('<script src="/demo.js"></script>');
await mkdir(out+'/en',{recursive:true});
await cp(new URL('booking-review-en.html',here),out+'/en/booking-review.html');
const fixture={id:'sample000',details_json:JSON.stringify({langue:'en',lits:1}),paye:1789,versement:1789,total:3577,arrivee:'2027-06-14',depart:'2027-06-15',echeance:'2027-05-15',payment_intent_id:'sample'};
for(const message of notificationsRecette(fixture,'2027-05-15')){
  const name=message.type==='solde'?'balance':'confirmation';
  const display=load('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Booking email | Chambalade</title></head><body><p><a href="/en/booking-review.html">Back to booking screens</a></p><p>Sample email. No message is sent.</p>'+message.html+'</body></html>');
  display('table a').attr('href','/en/booking-review.html');
  await writeFile(out+'/en/email-'+name+'.html',display.html());
}
await mkdir(out + '/stripe-form-en', {recursive:true});
await writeFile(out + '/stripe-form-en/index.html', en.html());
for (const rel of ['equestre','hebergements','hebergements.css','favicon.svg']) await cp(base + '/' + rel, out + '/' + rel, { recursive: true, force: true });
for (const name of await readdir(base + '/_astro')) {
  if (/\.(css|js|woff2?)$/.test(name)) await cp(base + '/_astro/' + name, out + '/_astro/' + name);
}
await cp(new URL('paiement-apercu.css', here), out + '/paiement-apercu.css');
await writeFile(out + '/_redirects', [
  '/ /recette-stripe/ 302',
  '/index.html /recette-stripe/ 302',
  '/reserver /recette-stripe/ 302',
  '/reserver/ /recette-stripe/ 302',
  '/reserver/index.html /recette-stripe/ 302',
  '/paiement-test /recette-stripe/ 302',
  '/paiement-test/ /recette-stripe/ 302',
  '/vue-gestion /recette-stripe/tableau/ 302',
  '/vue-gestion/ /recette-stripe/tableau/ 302',
  '/vue-gestion-exemple /recette-stripe/tableau/ 302',
  '/vue-gestion-exemple/ /recette-stripe/tableau/ 302',
].join('\n') + '\n');
await cp(new URL('demo.css', here), out + '/demo.css');
await cp(new URL('choix-parcours.js', here), out + '/choix-parcours.js');
const bundles = await build({ configFile: false, publicDir: false, build: { write: false, minify: true, lib: { entry: 'scripts/demo-reservation/modele.ts', formats: ['iife'], name: 'ChambaladeDemo' } } });
const js = (Array.isArray(bundles) ? bundles : [bundles])[0].output.find(x => x.type === 'chunk');
if (!js) throw Error('Adaptateur de simulation absent');
await writeFile(out + '/demo.js', js.code);
await writeFile(out + '/_headers', '/*\n  Content-Security-Policy: ' + csp + '\n  X-Robots-Tag: noindex, nofollow\n  Referrer-Policy: no-referrer\n');
// La recette Stripe privée est isolée de la simulation publique.
await mkdir(out+'/stripe-ecran',{recursive:true});
await cp(new URL('recette-stripe.html',here),out+'/stripe-ecran/index.html');
await cp(new URL('recette-stripe.js',here),out+'/recette-stripe.js');
await cp(new URL('politique-recette.mjs',here),out+'/politique-recette.mjs');
const worker = await build({ configFile: false, publicDir:false, build: {write:false, minify:true, lib:{entry:'scripts/demo-reservation/worker-recette.ts',formats:['es'],fileName:'worker'}}});
const moduleWorker = (Array.isArray(worker)?worker:[worker])[0].output.find(x=>x.type==='chunk');
if(!moduleWorker)throw Error('Module Stripe Sandbox absent');
await writeFile(out+'/_worker.js',moduleWorker.code);
await writeFile(out+'/_routes.json',JSON.stringify({version:1,include:['/recette-stripe/*'],exclude:[]}));
const revision = process.env.CF_PAGES_COMMIT_SHA;
if (/^[a-f0-9]{40}$/.test(revision ?? '')) {
  await writeFile(out + '/revision.json', JSON.stringify({ revision }) + '\n');
  await writeFile(out + '/_headers', '/revision.json\n  Cache-Control: no-store\n', { flag: 'a' });
}
console.log('Démo statique : ' + out);

