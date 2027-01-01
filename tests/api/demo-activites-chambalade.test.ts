import { describe, expect, it } from 'vitest';
import { libelleCreneauLocation } from '../../src/lib/reservation/catalogue';
import { devisRecette } from '../../scripts/demo-reservation/devis-recette';
import type { DemandeSejour } from '../../src/lib/reservation/types';
import tarifs from '../../scripts/demo-reservation/tarifs-demo.json';

const sejour: DemandeSejour = { arrivee: '2027-06-14', depart: '2027-06-15', adultes: 2, enfants: 0, chevaux: 0, chambres: [], litsDortoir: 2, activites: [] };

describe('Catalogue des activités de la démo Chambalade', () => {
  it('conserve les tarifs validés comme estimations distinctes, sans les débiter', () => {
    const attendu = { decouverte_cheval: 3000, initiation_montee: 4500, poney_30: 1200, poney_60: 2000, plateau_vos_chevaux: 4000, plateau_nos_chevaux: 6000, digonne_vos_chevaux: 6000, digonne_nos_chevaux: 8000, ptv_coache: 4000 };
    const activites = Object.keys(attendu).map(id => ({ id, date: sejour.arrivee, personnes: 2 })) as DemandeSejour['activites'];
    const sansActivites = devisRecette(sejour);
    const r = devisRecette({ ...sejour, activites });
    expect(r.erreurs).toEqual([]);
    expect(r.devis?.total_cents).toBe(sansActivites.devis?.total_cents);
    expect(r.devis?.complet).toBe(false);
    expect(r.devis?.acompte_cents).toBeNull();
    for (const [id, cents] of Object.entries(attendu)) {
      expect(r.devis?.lignes).toContainEqual(expect.objectContaining({ id, prix_unitaire_cents: cents, quantite: 2, total_cents: null, statut: 'a_confirmer' }));
    }
    expect(tarifs.activitesDemo.ptv_coache.unit).toBe('session');
  });
});

describe('Forfait gîte et locations', () => {
  const choix = (id: string) => ({ id, date: sejour.arrivee, personnes: 2, ...(id === 'carriere' ? {creneau:'10:00'} : id === 'ptv' ? {creneau:'matin'} : {}) }) as NonNullable<DemandeSejour['activites']>[number];
  for (const id of ['carriere', 'ptv']) {
    it(`refuse le forfait et la location ${id}, dans les deux ordres`, () => {
      for (const activites of [[choix('forfait_resident'), choix(id)], [choix(id), choix('forfait_resident')]]) {
        const r = devisRecette({ ...sejour, activites });
        expect(r.erreurs).toContainEqual(expect.objectContaining({ code: 'forfait_location_incompatible' }));
        expect(r.devis).toBeNull();
      }
    });
  }
  it('conserve les choix séparés et la séance coachée', () => {
    for (const ids of [['forfait_resident'], ['carriere', 'ptv'], ['forfait_resident', 'ptv_coache']]) {
      const r = devisRecette({ ...sejour, activites: ids.map(choix) });
      expect(r.erreurs).toEqual([]);
      if (ids.includes('forfait_resident')) expect(r.devis?.lignes).toContainEqual(expect.objectContaining({ id: 'forfait_resident', prix_unitaire_cents: 3000, quantite: 2 }));
    }
  });
});

describe('Créneaux souhaités des locations', () => {
  it('affiche les horaires de demi-journée confirmés', () => {
    expect(libelleCreneauLocation('matin', true)).toBe('Matin · 9 h–12 h');
    expect(libelleCreneauLocation('apres-midi', true)).toBe('Après-midi · 14 h–17 h');
    expect(libelleCreneauLocation('matin', false)).toBe('Morning · 9 am–noon');
    expect(libelleCreneauLocation('apres-midi', false)).toBe('Afternoon · 2–5 pm');
  });
  for (const id of ['carriere', 'ptv'] as const) {
    it(`exige et affiche le créneau de ${id}`, () => {
      const a = { id, date: sejour.arrivee, personnes: 1 };
      const sans = devisRecette({...sejour, activites:[a]});
      expect(sans.erreurs).toContainEqual(expect.objectContaining({code:'creneau_location_requis'}));
      const creneau = id === 'carriere' ? '10:30' : 'apres-midi';
      const avec = devisRecette({...sejour, activites:[{...a,creneau}]});
      expect(avec.erreurs).toEqual([]);
      expect(avec.devis?.lignes).toContainEqual(expect.objectContaining({id,creneau,statut:'a_confirmer'}));
      const invalide = devisRecette({...sejour, activites:[{...a, creneau:id === 'carriere' ? '25:00' : '10:30'}]});
      expect(invalide.erreurs).toContainEqual(expect.objectContaining({code:'creneau_location_requis'}));
    });
  }
});
