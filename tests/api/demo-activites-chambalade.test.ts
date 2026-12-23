import { describe, expect, it } from 'vitest';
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
