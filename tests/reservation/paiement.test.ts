import { expect, it } from 'vitest';
import { estimerAnnulation, planPaiement } from '../../src/lib/reservation/paiement';
import { ajouterJours } from '../../src/lib/reservation/dates';

const arrivee = '2027-04-09';
const p = planPaiement(20000, arrivee, 25, 30)!;
it('fige 25/75 au centime et calcule le J−30 calendaire', () => {
  expect(p).toMatchObject({ total_cents: 20000, acompte_cents: 5000, solde_cents: 15000, jour_j30: '2027-03-10' });
  expect(planPaiement(10002, arrivee, 25, 30)).toMatchObject({ total_cents: 10002, acompte_cents: 2501, solde_cents: 7501 });
});
it.each([[31, 100, 5000], [30, 50, 2500], [15, 50, 2500], [14, 25, 1250], [7, 25, 1250], [6, 0, 0], [0, 0, 0]])(
  'J−%d : %d %% de l’acompte uniquement',
  (jour, pourcentage, montant) => {
    expect(estimerAnnulation(p, arrivee, ajouterJours(arrivee, -jour), { acompteRecu: true, soldeRecu: false }))
      .toMatchObject({ statut: 'estimation', pourcentage, montant_cents: montant });
  },
);
it('ne rembourse rien lorsque rien n’a été reçu', () => {
  expect(estimerAnnulation(p, arrivee, '2027-02-01', { acompteRecu: false, soldeRecu: false })).toMatchObject({ montant_cents: 0 });
});
it('si reloué, estime le montant réellement payé, pas les sommes non perçues', () => {
  expect(estimerAnnulation(p, arrivee, '2027-04-08', { acompteRecu: true, soldeRecu: false, integralementReloue: true })).toMatchObject({ montant_cents: 5000 });
  expect(estimerAnnulation(p, arrivee, '2027-04-08', { acompteRecu: true, soldeRecu: true, integralementReloue: true })).toMatchObject({ montant_cents: 20000 });
});
it('envoie en revue manuelle une annulation sans relocation dont le solde a été payé', () => {
  expect(estimerAnnulation(p, arrivee, '2027-04-08', { acompteRecu: true, soldeRecu: true })).toMatchObject({ statut: 'a_verifier' });
});
