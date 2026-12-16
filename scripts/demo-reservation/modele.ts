import tarifsDemo from './tarifs-demo.json';
import donnees from '../../src/generated/reservation.json';
import { parseReservationConfig } from '../../src/lib/reservation/config';
import { calculerDevis } from '../../src/lib/reservation/devis';
import { validerSejour } from '../../src/lib/reservation/disponibilites';
import { ajouterJours } from '../../src/lib/reservation/dates';
import type { DemandeSejour } from '../../src/lib/reservation/types';

const config = parseReservationConfig(donnees);
// Démo isolée : ces réponses n'atteignent jamais un serveur.
const premiere = '2027-05-01', reference = 'DEMO-CHB-0001';
let fournirJeton: ((jeton: string) => void) | undefined;
window.turnstile = {
  render: (_cible, options) => {
    const callback = options.callback;
    fournirJeton = typeof callback === 'function' ? jeton => callback(jeton) : undefined;
    queueMicrotask(() => fournirJeton?.('chambalade-demo'));
    return 'chambalade-demo';
  },
  reset: () => queueMicrotask(() => fournirJeton?.('chambalade-demo')),
};
window.fetch = async (entree, init) => {
  const url = new URL(typeof entree === 'string' || entree instanceof URL ? entree : entree.url, location.href);
  if (url.origin !== location.origin) return Response.json({}, { status: 404 });
  if (url.pathname === '/api/disponibilites') {
    const du = url.searchParams.get('du') ?? '', au = url.searchParams.get('au') ?? '';
    const nuits = [];
    for (let jour = du; /^\d{4}-\d{2}-\d{2}$/.test(jour) && jour < au && nuits.length < 62; jour = ajouterJours(jour, 1)) {
      const n = jour >= premiere ? 1 : 0;
      nuits.push({ nuit: jour, libres: { chambre_privee: n, chambre_2: n, chambre_3: n, dortoir: 6 * n, paddocks: null } });
    }
    return Response.json({ nuits });
  }
  if (url.pathname !== '/api/devis' && url.pathname !== '/api/demandes') return Response.json({}, { status: 404 });
  const soumission = url.pathname.endsWith('/demandes');
  const body = JSON.parse(String(init?.body));
  const demande: DemandeSejour = soumission ? body.sejour : body;
  // La démo réutilise les trois champs existants ; le troisième représente une demande de bagages, jamais une livraison à 10 €.
  const { courses_roybon = 0, courses_intermarche = 0, courses_superu = 0, ...autresOptions } = demande.options ?? {};
  const avecBagages = courses_superu > 0;
  const sejour: DemandeSejour = { ...demande, options: autresOptions, activites: demande.activites?.map(a => a.id === 'forfait_resident' ? { ...a, date: demande.arrivee } : a) };
  const erreurs = validerSejour(config, sejour, '2026-12-14', { activitesDemo: tarifsDemo.activitesDemo }).filter(e => e.code !== 'trop_tot');
  if ([[courses_roybon, 1], [courses_intermarche, 1], [courses_superu, 1]].some(([nombre, maximum]) => !Number.isInteger(nombre) || nombre < 0 || nombre > maximum)) {
    erreurs.push({ code: 'option_invalide', message: 'Vérifiez le nombre de livraisons ou la demande de transfert.' });
  }
  if (sejour.arrivee < premiere) erreurs.push({ code: 'trop_tard', message: 'Date antérieure à l’ouverture fictive.' });
  if (erreurs.length) return Response.json({ erreurs }, { status: 422 });
  const taxe = tarifsDemo.taxeSejourRoybon;
  const taxeSejourDemoCents = sejour.arrivee >= taxe.du && sejour.depart <= taxe.au ? taxe.tarifCents : undefined;
  const devis = calculerDevis(config, {
    ...sejour,
    options: { ...autresOptions, courses_roybon, courses_intermarche },
    activites: [...(sejour.activites ?? []), ...(avecBagages ? [{ id: 'bagages' as const, date: sejour.arrivee, personnes: courses_superu }] : [])],
  }, { chiffrerChevauxSurDemande: true, optionsSurDemande: ['courses_roybon', 'courses_intermarche'], activitesDemo: tarifsDemo.activitesDemo, taxeSejourDemoCents });
  if (avecBagages) {
    const ligne = devis.lignes.find(l => l.id === 'bagages');
    if (ligne) delete ligne.date;
  }
  // Tarif indicatif de la démo, sans confirmer automatiquement l’activité.
  for (const ligne of devis.lignes) {
    if (ligne.id === 'forfait_resident') {
      ligne.prix_unitaire_cents = tarifsDemo.forfaitGiteCents;
      delete ligne.date;
    }
  }
  // Le linge de lit déjà compris est signalé dans l’hébergement, pas comme ligne du devis.
  devis.lignes = devis.lignes.filter(ligne => ligne.id !== 'draps_dortoir' || ligne.statut !== 'incluse');
  return Response.json({ ok: true, devis, ...(soumission ? { reference } : {}) }, { status: soumission ? 201 : 200 });
};

document.addEventListener('DOMContentLoaded', () => {
  const el = (id: string) => document.getElementById(id)!;
  const input = (id: string) => el(id) as HTMLInputElement;
  const change = (target: HTMLInputElement, valeur: string) => {
    target.value = valeur; target.dispatchEvent(new Event('change', { bubbles: true }));
  };
  input('nom').value = 'Exemple';
  input('prenom').value = 'Camille';
  input('email').value = 'camille@example.invalid';
  input('consentement').checked = true;
  async function attendre(selecteur: string) {
    for (let i = 0; i < 80; i++) {
      const node = document.querySelector<HTMLElement>(selecteur);
      if (node) return node;
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    throw new Error('Contrôle indisponible');
  }
  async function exemple(solo: boolean) {
    try {
      if (!(await attendre('.cal-jour[data-date="2027-05-09"]'))) return;
      (el('effacer-dates') as HTMLButtonElement).click();
      change(input('adultes'), solo ? '1' : '2');
      change(input('enfants'), '0');
      change(input('chevaux'), '0');
      change(input('lits'), solo ? '1' : '0');
      for (const option of document.querySelectorAll<HTMLInputElement>('[data-option]')) {
        if (option.type === 'checkbox') {
          option.checked = false;
          option.dispatchEvent(new Event('change', { bubbles: true }));
        } else change(option, '0');
      }
      for (const c of document.querySelectorAll<HTMLInputElement>('input[name="chambres"]')) {
        c.checked = !solo && c.value === 'chambre_3';
        c.dispatchEvent(new Event('change', { bubbles: true }));
      }
      el('activites').querySelectorAll<HTMLButtonElement>('[data-enlever-activite]').forEach(x => x.click());
      (await attendre('.cal-jour[data-date="2027-05-09"]')).click();
      await attendre('#effacer-dates:not([hidden])');
      (await attendre(solo ? '.cal-jour[data-date="2027-05-10"]' : '.cal-jour[data-date="2027-05-11"]')).click();
      if (!solo) {
        change(await attendre('[data-repas="diners"][data-date="2027-05-09"]') as HTMLInputElement,'1');
        change(await attendre('[data-repas="piqueniques"][data-date="2027-05-10"]') as HTMLInputElement,'2');
      }
      el('demo-statut').textContent = solo ? 'Exemple solo chargé : 1 adulte, 1 lit.' : 'Exemple chargé : 2 personnes, 1 dîner et 2 pique-niques.';
    } catch { el('demo-statut').textContent = 'Rechargez la démo avant de réessayer cet exemple.'; }
  }
  el('exemple').addEventListener('click', () => void exemple(false));
  el('exemple-solo').addEventListener('click', () => void exemple(true));
});
