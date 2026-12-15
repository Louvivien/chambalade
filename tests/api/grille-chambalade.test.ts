import { describe, expect, it } from 'vitest';
import configJson from '../../src/generated/reservation.json';
import { parseReservationConfig } from '../../src/lib/reservation/config';
import { gererDevis } from '../../src/lib/api/devis';
import { gererCreationDemande } from '../../src/lib/api/creation';
import { construireEmail } from '../../src/lib/emails/modeles';
import { creerDeps, postJson } from './aide';
import type { DemandeSejour } from '../../src/lib/reservation/types';

const config = parseReservationConfig(configJson);
const sejour: DemandeSejour = {
  arrivee: '2027-04-09', depart: '2027-04-11', adultes: 2, enfants: 0, chevaux: 0,
  chambres: ['chambre_3'], litsDortoir: 0,
  diners: [{ date: '2027-04-09', personnes: 1 }],
  dejeuners: [{ date: '2027-04-10', personnes: 2 }],
};
const contact = { prenom: 'Test', nom: 'Local', email: 'chambalade@example.invalid' };
const corps = (s: DemandeSejour) => ({ sejour: s, contact, langue: 'en', consentement: true, turnstile_token: 'test' });

describe('Grille Chambalade du 14 décembre', () => {
  it('serveur : deux nuits + un dîner + deux pique-niques, hors taxe inconnue', async () => {
    const { deps } = creerDeps({ config });
    const res = await gererDevis(postJson('/api/devis', { ...sejour, total_cents: 1 }), deps);
    expect(res.status).toBe(200);
    const { devis } = await res.json();
    expect(devis).toMatchObject({
      total_cents: 20000, complet: false, acompte_cents: null,
      echeancier: { pourcentage_acompte: 25, solde_cents: null, demande_manuelle_le: '2027-03-10' },
    });
    expect(devis.lignes).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'diner', total_cents: 2000, repas: sejour.diners }),
      expect.objectContaining({ id: 'dejeuner', total_cents: 3000, repas: sejour.dejeuners }),
      expect.objectContaining({ id: 'taxe_sejour', statut: 'a_confirmer', total_cents: null }),
    ]));
    expect(config.units.chambre_privee.label).toMatch(/Chambre 3/);
  });

  it('dortoir à 35 € par lit, linge inclus ; aucun chien sans chambre', async () => {
    const { deps } = creerDeps({ config });
    const dortoir: DemandeSejour = { ...sejour, adultes: 1, chambres: [], litsDortoir: 1, diners: [], dejeuners: [], depart: '2027-04-10' };
    const res = await gererDevis(postJson('/api/devis', dortoir), deps);
    const { devis } = await res.json();
    expect(devis.total_cents).toBe(3500);
    expect(devis.lignes).toContainEqual(expect.objectContaining({ id: 'draps_dortoir', statut: 'incluse', total_cents: 0 }));
    const invalide = await gererDevis(postJson('/api/devis', { ...dortoir, options: { chiens: 1 } }), deps);
    expect(invalide.status).toBe(422);
  });

  it('devis garde les tarifs connus, places cheval et balade non confirmées et sans occupation équestre', async () => {
    const { db, deps } = creerDeps({ config, env: { TURNSTILE_SECRET: 'test-only', RATE_LIMIT_SALT: 'test-only' },
      fetch: async () => Response.json({ success: true }) });
    const s: DemandeSejour = { ...sejour, chevaux: 1, options: { chiens: 2, serviettes: 1, aliment_cheval: 1 },
      activites: [{ id: 'balade', date: '2027-04-10', personnes: 2 }] };
    const res = await gererCreationDemande(postJson('/api/demandes', corps(s), { 'CF-Connecting-IP': '203.0.113.7' }), deps);
    expect(res.status).toBe(201);
    const { devis } = await res.json();
    expect(devis.total_cents).toBe(22700);
    expect(devis.lignes).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'cheval', statut: 'a_confirmer', prix_unitaire_cents: 1000 }),
      expect.objectContaining({ id: 'balade', statut: 'a_confirmer', date: '2027-04-10', quantite: 2, prix_unitaire_cents: 8000, total_cents: null }),
    ]));
    expect(db.sqlite.prepare('SELECT unite FROM occupations').all()).toEqual([{ unite: 'chambre_3' }, { unite: 'chambre_3' }]);
    const d = db.sqlite.prepare('SELECT * FROM demandes').get()!;
    expect(JSON.parse(String(d.choix))).toMatchObject(s);
    const email = construireEmail('nouvelle', {
      ...contact, reference: String(d.reference), langue: 'en', telephone: null, message: null,
      date_arrivee: s.arrivee, date_depart: s.depart, nb_adultes: 2, nb_enfants: 0, nb_chevaux: 1,
      choix: s, devis, expire_at: null, acompte_cents: null,
    }, { heures: 48 });
    expect(email.texte).toMatch(/Balade encadrée.*10 avril.*× 2/);
    expect(email.texte).toMatch(/Dîners.*9 avril.*× 1/);
  });

  it.each([
    { options: { chiens: 3 } },
    { diners: [...sejour.diners!, ...sejour.diners!] },
    { activites: [{ id: 'balade', date: '2027-04-12', personnes: 2 }] },
    { activites: [{ id: 'initiation_carriere', date: '2027-04-10', personnes: 3 }] },
  ])('refuse une sélection impossible : %j', async choix => {
    const { deps } = creerDeps({ config });
    expect((await gererDevis(postJson('/api/devis', { ...sejour, ...choix }), deps)).status).toBe(422);
  });

  it('réservation solo : pique-nique et dîner le jour du départ ont chacun leur ligne', async () => {
    const { deps } = creerDeps({ config });
    const jour = '2027-04-10';
    const solo = { ...sejour, adultes: 1, chambres: [], litsDortoir: 1, depart: jour,
      diners: [{ date: jour, personnes: 1 }], dejeuners: [], piqueniques: [{ date: jour, personnes: 1 }] };
    const res = await gererDevis(postJson('/api/devis', solo), deps);
    expect(res.status).toBe(200);
    const { devis } = await res.json();
    expect(devis.total_cents).toBe(7000);
    expect(devis.lignes).toContainEqual(expect.objectContaining({ id: 'pique_nique', total_cents: 1500, repas: solo.piqueniques }));
    const invalide = await gererDevis(postJson('/api/devis', { ...solo, dejeuners: solo.piqueniques }), deps);
    expect(invalide.status).toBe(422);
  });

  it('calcule le montant 25/75 seulement quand le total est complet', async () => {
    const regles = structuredClone(config);
    // Taxe fictive explicitement injectée pour le test, pas pour la production.
    regles.prices.taxe_sejour = { amount_cents: 100, validated: true, unit: 'adult_night' };
    const { deps } = creerDeps({ config: regles });
    const { devis } = await (await gererDevis(postJson('/api/devis', sejour), deps)).json();
    expect(devis).toMatchObject({ total_cents: 20400, acompte_cents: 5100,
      echeancier: { solde_cents: 15300, demande_manuelle_le: '2027-03-10' } });
  });
});
