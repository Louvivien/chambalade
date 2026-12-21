import test from 'node:test';
import assert from 'node:assert/strict';
import { appliquerEcheancierRecette, estimerRemboursementRecette, repartitionRecette, versionPolitique } from './politique-recette.mjs';

const arrivee = '2027-05-01';
test('J−31 : 50/50 au centime ; à J−30 et après : totalité', () => {
 assert.deepEqual(repartitionRecette(10001, arrivee, '2027-03-31'), { echeance: '2027-04-01', versement: 5001, solde: 5000 });
 for (const date of ['2027-04-01', '2027-04-02']) {
  assert.deepEqual(repartitionRecette(10001, arrivee, date), { echeance: '2027-04-01', versement: 10001, solde: 0 });
 }
 const devis = { total_cents: 20000, complet: true };
 appliquerEcheancierRecette(devis, arrivee, '2027-03-31');
 assert.equal(devis.acompte_cents, 10000);
 assert.equal(devis.echeancier.solde_cents, 10000);
 appliquerEcheancierRecette(devis, arrivee, '2027-04-01');
 assert.equal(devis.acompte_cents, 20000);
 assert.equal(devis.echeancier, undefined);
});
test('annulation : seuils J−31, J−30, J−15 et J−14', () => {
 const d = { versionPolitique, arrivee, total:20000, versement:10000, initialPaye:10000, paye:10000 };
 for(const [date, montant] of [['2027-03-31',10000],['2027-04-01',5000],['2027-04-16',5000],['2027-04-17',0]]) {
  assert.deepEqual(estimerRemboursementRecette(d,date,false), { montant });
 }
 assert.deepEqual(estimerRemboursementRecette({...d,paye:20000},'2027-04-17',true), { montant:20000 });
 assert.deepEqual(estimerRemboursementRecette(d,'2027-04-17',true), { montant:10000 });
 const payeEnUneFois={...d,versement:20000,initialPaye:20000,paye:20000};
 assert.deepEqual(estimerRemboursementRecette(payeEnUneFois,'2027-04-01',false), { montant:10000 });
 assert.deepEqual(estimerRemboursementRecette({...d,paye:20000},'2027-04-16',false), { montant:10000 });
 assert.deepEqual(estimerRemboursementRecette(payeEnUneFois,'2027-04-17',true), { montant:20000 });
 assert.equal(estimerRemboursementRecette({...d,versionPolitique:undefined},'2027-04-17',true),null);
});
