import { dateParis, nuits } from '../lib/reservation/dates';
import { extras, activites, conflitForfaitGite, messageConflitForfaitGite, typeCreneauLocation, libelleCreneauLocation, type ExtraId, type ActiviteId } from '../lib/reservation/catalogue';
import { dateComplete, dateCourte, fixerLangue, libelleNuits, remplir, type Langue } from '../lib/reserver/formats';
import { messageApi, type ErreurApi } from '../lib/reserver/messages';
import { entierBorne, nettoyerRepas, sejourDepuisEtat } from '../lib/reserver/sejour';
import { etatInitial, type EtatFormulaire, type LibresParNuit, type Regles } from '../lib/reserver/types';
import { creerCalendrier } from './calendrier';
import { creerDevis, nomCourt } from './devis';
import { brancherEnvoi } from './envoi';
import { el, trouver, vider } from './dom';

// Données publiques posées dans la page à la construction : textes du contenu, règles de séjour, clé Turnstile.
interface Donnees { locale: Langue; text: Record<string, any>; regles: Regles; siteKey: string; sansDejeunerSurPlace?: boolean; plafondsOptionsDemo?: Partial<Record<ExtraId, number>>; activitesDemo?: Record<string, { max: number | null }>; activitesSansDate?: string[] }
const donnees: Donnees = JSON.parse(trouver('reserver-donnees').textContent ?? '{}');
const { text, regles } = donnees;
fixerLangue(donnees.locale);
const traduire = (e: ErreurApi) => messageApi(e, { serverErrors: text.serverErrors ?? {}, unitNames: text.unitNames ?? {}, nights: { one: text.dates.nightsOne, many: text.dates.nightsMany }, regles });
const nomsUnites = Object.fromEntries(Object.entries(text.lodging.rooms as Record<string, string>).map(([id, libelle]) => [id, nomCourt(libelle)]));

const etat: EtatFormulaire = etatInitial();
const quantites = { diners: {} as Record<string, number>, dejeuners: {} as Record<string, number>, piqueniques: {} as Record<string, number> };
etat.quantitesRepas = quantites;
/** Un choix a changé : le devis est redemandé et le résumé d’erreurs se remet à jour. */
const signaler = () => { devis.planifier(); document.dispatchEvent(new CustomEvent('reserver:change')); };
const formulaire = trouver<HTMLFormElement>('formulaire');
const champ = <T extends HTMLElement>(id: string) => trouver<T>(id);
const devis = creerDevis({ zone: trouver('devis-contenu'), textes: text.quote, nomsUnites, traduire, sejour: () => sejourDepuisEtat(etat, regles) });
const casesChambres = () => [...formulaire.querySelectorAll<HTMLInputElement>('input[name="chambres"]')];

/** Relit les champs de groupe et d’hébergement dans l’état. */
function lireChoix() {
  etat.adultes = entierBorne(champ<HTMLInputElement>('adultes').value, 30, 1);
  etat.enfants = entierBorne(champ<HTMLInputElement>('enfants').value, 30);
  etat.chevaux = entierBorne(champ<HTMLInputElement>('chevaux').value, 30);
  etat.litsDortoir = entierBorne(champ<HTMLInputElement>('lits').value, regles.litsDortoir);
  etat.chambres = casesChambres().filter(c => c.checked).map(c => c.value as EtatFormulaire['chambres'][number]);
  lireOptions();
}

function lireOptions() {
  etat.options = {};
  for (const input of formulaire.querySelectorAll<HTMLInputElement>('[data-option]')) {
    const id = input.dataset.option as ExtraId;
    const plafondDemo = donnees.plafondsOptionsDemo?.[id];
    // Dans la démo, les chiens se saisissent avant de choisir les chambres ; le devis contrôle ensuite la capacité.
    const max = id === 'chiens' ? (plafondDemo ?? etat.chambres.length * 2)
      : id === 'aliment_cheval' && etat.chevaux === 0 ? 0 : (plafondDemo ?? extras[id].max);
    input.disabled = max === 0;
    if (input.type === 'checkbox') {
      etat.options[id] = !input.disabled && input.checked ? 1 : 0;
      continue;
    }
    input.max = String(max);
    const quantite = entierBorne(input.value, max);
    if (input.value !== '' && Number(input.value) !== quantite) input.value = String(quantite);
    etat.options[id] = quantite;
  }
}

const zoneActivites = champ('activites');
const ajouterActivite = champ<HTMLButtonElement>('ajouter-activite');
const erreurForfait = el('p', { class: 'erreur', role: 'alert', id: 'erreur-forfait-location' });
erreurForfait.hidden = true;
zoneActivites.before(erreurForfait);
function actualiserConflitForfait() {
  const conflit = !!donnees.activitesSansDate?.includes('forfait_resident') && conflitForfaitGite(etat.activites ?? []);
  const message = conflit ? messageConflitForfaitGite[donnees.locale] : '';
  if (erreurForfait.textContent !== message) erreurForfait.textContent = message;
  erreurForfait.hidden = !conflit;
  for (const select of zoneActivites.querySelectorAll<HTMLSelectElement>('[data-activite-id]')) {
    const concerne = conflit && ['forfait_resident', 'carriere', 'ptv'].includes(select.value);
    select.setCustomValidity(concerne ? message : '');
    if (concerne) { select.setAttribute('aria-invalid', 'true'); select.setAttribute('aria-errormessage', erreurForfait.id); }
    else { select.removeAttribute('aria-invalid'); select.removeAttribute('aria-errormessage'); }
  }
}

function lireActivites() {
  const lignes = [...zoneActivites.querySelectorAll<HTMLElement>('.activite')];
  ajouterActivite.disabled = !etat.arrivee || !etat.depart || lignes.length >= 14;
  for (const bouton of formulaire.querySelectorAll<HTMLButtonElement>('[data-choisir-activite]')) bouton.disabled = ajouterActivite.disabled;
  etat.activites = [];
  if (!etat.arrivee || !etat.depart) { vider(zoneActivites); actualiserConflitForfait(); return; }
  for (const ligne of lignes) {
    const id = ligne.querySelector<HTMLSelectElement>('[data-activite-id]')!.value as ActiviteId;
    const date = ligne.querySelector<HTMLInputElement>('[data-activite-date]')!;
    const nombre = ligne.querySelector<HTMLInputElement>('[data-activite-personnes]')!;
    const sansDate = donnees.activitesSansDate?.includes(id) ?? false;
    const item = donnees.activitesDemo?.[id] ?? activites[id];
    if (!item) continue;
    date.closest('label')!.hidden = sansDate;
    date.disabled = sansDate;
    date.min = etat.arrivee; date.max = etat.depart;
    if (sansDate || !date.value || date.value < date.min || date.value > date.max) date.value = date.min;
    const voyageurs = etat.adultes + etat.enfants;
    nombre.max = String(Math.min(voyageurs, item.max ?? voyageurs));
    const personnes = entierBorne(nombre.value, Number(nombre.max), 1);
    nombre.value = String(personnes);
    const typeCreneau = donnees.activitesSansDate?.includes('forfait_resident') ? typeCreneauLocation(id) : null;
    if (donnees.activitesSansDate?.includes('forfait_resident') && !ligne.querySelector('[data-activite-heure]')) {
      const fr = donnees.locale === 'fr';
      const heure = el('label', { class: 'champ', hidden: true }, [fr ? 'Heure de début souhaitée (1 h)' : 'Preferred start time (1 hour)', el('input', {type:'time','data-activite-heure':'',disabled:true})]);
      const demiJournee = el('label', { class: 'champ', hidden: true }, [fr ? 'Demi-journée souhaitée' : 'Preferred half-day', el('select', {'data-activite-demi-journee':'',disabled:true}, [el('option',{value:''},[fr?'Choisir un créneau':'Choose a time slot']),el('option',{value:'matin'},[libelleCreneauLocation('matin', fr)]),el('option',{value:'apres-midi'},[libelleCreneauLocation('apres-midi', fr)])])]);
      date.closest('label')!.after(heure, demiJournee);
    }
    const heure = ligne.querySelector<HTMLInputElement>('[data-activite-heure]');
    const demiJournee = ligne.querySelector<HTMLSelectElement>('[data-activite-demi-journee]');
    for (const [champCreneau, actif] of [[heure, typeCreneau === 'heure'], [demiJournee, typeCreneau === 'demi-journee']] as const) {
      if (!champCreneau) continue;
      champCreneau.closest('label')!.hidden = !actif;
      champCreneau.required = actif;
      champCreneau.disabled = !actif;
      if (!actif) champCreneau.value = '';
    }
    const creneau = typeCreneau === 'heure' ? heure?.value : typeCreneau === 'demi-journee' ? demiJournee?.value : undefined;
    etat.activites.push({ id, date: date.value, personnes, ...(creneau ? { creneau } : {}) });
  }
  actualiserConflitForfait();
}
function ajouterSouhait(id?: string) {
  if (ajouterActivite.disabled) return;
  zoneActivites.append(champ<HTMLTemplateElement>('modele-activite').content.cloneNode(true));
  const select = zoneActivites.lastElementChild?.querySelector('select');
  if (id && select) select.value = id;
  lireActivites(); signaler();
  select?.focus();
}
ajouterActivite.addEventListener('click', () => ajouterSouhait());
for (const bouton of formulaire.querySelectorAll<HTMLButtonElement>('[data-choisir-activite]')) {
  bouton.addEventListener('click', () => ajouterSouhait(bouton.dataset.choisirActivite));
}
for (const bouton of formulaire.querySelectorAll<HTMLButtonElement>('[data-equestre-defile]')) {
  bouton.addEventListener('click', () => {
    const piste = champ('equestre-cartes');
    const largeur = piste.firstElementChild?.getBoundingClientRect().width ?? piste.clientWidth;
    piste.scrollBy({ left: Number(bouton.dataset.equestreDefile) * (largeur + 13),
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  });
}
zoneActivites.addEventListener('click', ev => {
  const bouton = (ev.target as HTMLElement).closest('[data-enlever-activite]');
  if (bouton) { bouton.closest('.activite')?.remove(); lireActivites(); signaler(); ajouterActivite.focus(); }
});

/** Affiche les dates choisies. */
function afficherDates() {
  champ('date-arrivee').textContent = etat.arrivee ? dateComplete(etat.arrivee) : text.dates.none;
  champ('date-arrivee').dataset.iso = etat.arrivee ?? '';
  champ('date-depart').textContent = etat.depart ? dateComplete(etat.depart) : text.dates.none;
  const n = etat.arrivee && etat.depart ? nuits(etat.arrivee, etat.depart).length : 0;
  champ('nombre-nuits').textContent = n > 0 ? libelleNuits(n, text.dates.nightsOne, text.dates.nightsMany) : '';
  champ('effacer-dates').hidden = !etat.arrivee;
}

/** Une quantité indépendante par date et par repas. */
function afficherRepas() {
  const zone = champ('repas');
  vider(zone);
  if (!etat.arrivee || !etat.depart) { zone.append(el('p', { class: 'aide' }, [text.meals.noDates])); return; }
  const soirs = new Set(nuits(etat.arrivee, etat.depart));
  const jours = [...soirs, etat.depart];
  for (const jour of jours) {
    const ligne = el('div', { class: 'repas-jour', role: 'group', 'aria-label': dateComplete(jour) });
    const case_ = (type: 'dejeuners' | 'diners' | 'piqueniques', libelle: string) => {
      const autre = type === 'diners' ? 0 : quantites[type === 'dejeuners' ? 'piqueniques' : 'dejeuners'][jour] ?? 0;
      const max = Math.max(0, etat.adultes + etat.enfants - autre);
      const input = el('input', { type: 'number', min: 0, max, inputmode: 'numeric', 'data-repas': type, 'data-date': jour, value: Math.min(max, quantites[type][jour] ?? 0) });
      return el('label', { class: 'champ' }, [el('span', {}, [remplir(libelle, { date: dateCourte(jour) })]), input]);
    };
    const fr = donnees.locale === 'fr';
    if (!donnees.sansDejeunerSurPlace) ligne.append(case_('dejeuners', fr ? 'Déjeuner sur place · {date} · 15 €' : 'Lunch at the gîte · {date} · €15'));
    ligne.append(case_('piqueniques', fr ? 'Pique-nique à emporter · {date} · 15 €' : 'Takeaway picnic · {date} · €15'));
    ligne.append(case_('diners', jour === etat.depart ? (fr ? 'Dîner du jour du départ · {date} · 20 €' : 'Departure-day dinner · {date} · €20') : (fr ? 'Dîner · {date} · 20 €' : 'Dinner · {date} · €20')));
    zone.append(ligne);
  }
}

async function chargerDisponibilites(du: string, au: string): Promise<LibresParNuit> {
  const reponse = await fetch(`/api/disponibilites?du=${du}&au=${au}`, { headers: { Accept: 'application/json' } });
  if (!reponse.ok) throw new Error('disponibilités indisponibles');
  const corps = (await reponse.json()) as { nuits: Array<{ nuit: string; libres: LibresParNuit[string] }> };
  return Object.fromEntries(corps.nuits.map(n => [n.nuit, n.libres]));
}


let revisionDisponibilites = 0;
/** Le calendrier aide à choisir une date ; les fiches comparent chaque hébergement sur tout le séjour. */
async function afficherDisponibilitesHebergements() {
  const revision = ++revisionDisponibilites;
  const fr = donnees.locale === 'fr';
  const liste = [...casesChambres(), champ<HTMLInputElement>('lits')];
  const afficher = (input: HTMLInputElement, texte = '', indisponible = false) => {
    const fiche = input.closest<HTMLElement>('.fiche-hebergement')!;
    const statut = fiche.querySelector<HTMLElement>('[data-statut-hebergement]')!;
    fiche.classList.toggle('fiche-indisponible', indisponible);
    // Garder une sélection existante modifiable : l'utilisateur doit pouvoir la retirer.
    input.disabled = indisponible && (input.type === 'checkbox' ? !input.checked : Number(input.value) === 0);
    statut.hidden = !texte;
    statut.textContent = texte;
  };
  const { arrivee, depart } = etat;
  const dates = arrivee && depart ? nuits(arrivee, depart) : [];
  if (!arrivee || !depart || dates.length === 0 || dates.length > regles.fenetreMax) {
    for (const input of liste) afficher(input);
    return;
  }
  for (const input of liste) afficher(input, fr ? 'Vérification des disponibilités…' : 'Checking availability…');
  try {
    const stock = await chargerDisponibilites(arrivee, depart);
    if (revision !== revisionDisponibilites) return;
    for (const input of liste) {
      const id = input.type === 'checkbox' ? input.value as EtatFormulaire['chambres'][number] : 'dortoir';
      const bloquees = dates.filter(n => stock[n]?.[id] === 0);
      if (bloquees.length) {
        const premier = dateComplete(bloquees[0]!);
        const autres = bloquees.length - 1;
        afficher(input, fr
          ? `Indisponible · nuit du ${premier}${autres ? ` (+ ${autres} autre${autres === 1 ? '' : 's'})` : ''}`
          : `Unavailable · night of ${premier}${autres ? ` (+ ${autres} more)` : ''}`, true);
        continue;
      }
      const places = dates.map(n => stock[n]?.[id]);
      if (places.some(n => typeof n !== 'number')) {
        afficher(input, fr ? 'Disponibilité non vérifiée' : 'Availability not verified');
      } else if (id === 'dortoir') {
        const min = Math.min(...places.map(n => n ?? 0));
        afficher(input, fr ? `${min} lit${min > 1 ? 's' : ''} disponible${min > 1 ? 's' : ''} sur ces dates` : `${min} bed${min > 1 ? 's' : ''} available for these dates`);
      } else {
        afficher(input, fr ? 'Disponible sur ces dates' : 'Available for these dates');
      }
    }
  } catch {
    if (revision !== revisionDisponibilites) return;
    for (const input of liste) afficher(input, fr ? 'Disponibilité non vérifiée' : 'Availability not verified');
  }
}

const calendrier = creerCalendrier({
  racine: champ('calendrier'),
  textes: text.dates,
  regles,
  aujourdhui: dateParis(new Date()),
  choix: () => ({ ...etat, chevaux: regles.chevalSurDemande ? 0 : etat.chevaux }),
  selection: () => etat,
  charger: chargerDisponibilites,
  onSelection: (arrivee, depart) => {
    etat.arrivee = arrivee; etat.depart = depart;
    Object.assign(etat, nettoyerRepas(etat));
    for (const type of ['diners', 'dejeuners', 'piqueniques'] as const) for (const jour of Object.keys(quantites[type])) if (!(etat[type] ?? []).includes(jour)) delete quantites[type][jour];
    afficherDates();
    afficherRepas(); lireActivites();
    void afficherDisponibilitesHebergements();
    signaler();
  },
});

formulaire.addEventListener('change', ev => {
  const cible = ev.target as HTMLInputElement;
  if (cible.name === 'chambres' && !cible.checked && cible.closest('.fiche-indisponible')) cible.disabled = true;
  if (cible.name === 'lits' && Number(cible.value) === 0 && cible.closest('.fiche-indisponible')) cible.disabled = true;
  if (cible.dataset.repas) {
    const type = cible.dataset.repas as 'dejeuners' | 'diners' | 'piqueniques';
    const jour = cible.dataset.date!;
    const portions = entierBorne(cible.value, Number(cible.max));
    quantites[type][jour] = portions;
    cible.value = String(portions);
    etat[type] = portions > 0 ? [...new Set([...(etat[type] ?? []), jour])] : (etat[type] ?? []).filter(d => d !== jour);
    if (type !== 'diners') {
      const autre = type === 'dejeuners' ? 'piqueniques' : 'dejeuners';
      const el = cible.closest('.repas-jour')?.querySelector<HTMLInputElement>(`[data-repas=${autre}]`);
      if (el) el.max = String(etat.adultes + etat.enfants - portions);
    }
  } else if (cible.dataset.option) {
    lireOptions();
  } else if (cible.closest('.activite')) {
    lireActivites();
  } else if (['adultes', 'enfants', 'chevaux', 'lits', 'chambres'].includes(cible.name)) {
    lireChoix();
    const max = etat.adultes + etat.enfants;
    for (const jour of Object.keys(quantites.dejeuners)) quantites.dejeuners[jour] = Math.min(max, quantites.dejeuners[jour]!);
    for (const jour of Object.keys(quantites.piqueniques)) quantites.piqueniques[jour] = Math.min(max - (quantites.dejeuners[jour] ?? 0), quantites.piqueniques[jour]!);
    for (const jour of Object.keys(quantites.diners)) quantites.diners[jour] = Math.min(max, quantites.diners[jour]!);
    afficherRepas(); lireActivites();
    calendrier.rafraichir();
  } else return;
  signaler();
});
// Les champs numériques se mettent à jour pendant la frappe pour que le calendrier suive.
formulaire.addEventListener('input', ev => {
  const cible = ev.target as HTMLInputElement;
  if (['adultes', 'enfants', 'chevaux', 'lits'].includes(cible.name)) { lireChoix(); calendrier.rafraichir(); signaler(); }
});

champ('effacer-dates').addEventListener('click', () => {
  etat.arrivee = null; etat.depart = null;
  Object.assign(etat, nettoyerRepas(etat));
  quantites.diners = {}; quantites.dejeuners = {}; quantites.piqueniques = {};
  afficherDates(); afficherRepas(); lireActivites(); calendrier.rafraichir();
  void afficherDisponibilitesHebergements();
  signaler();
});

lireChoix();
lireActivites();
afficherDates();
brancherEnvoi({ etat, regles, text, siteKey: donnees.siteKey, nomsUnites, traduire, apresConflit: () => { calendrier.invalider(); void afficherDisponibilitesHebergements(); devis.actualiser(); } });
formulaire.hidden = false;
