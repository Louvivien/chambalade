import test from 'node:test';
import assert from 'node:assert/strict';
import { notificationsRecette } from './notifications-recette.mjs';
const d = { id: 'a1234567-89ab-cdef-0123-456789abcdef', arrivee: '2027-05-31', depart:'2027-06-02', echeance:'2027-05-01', total:20000, versement:5000, paye:5000, solde_paye:0, payment_intent_id:'pi_test', details_json:'{"chambres":["chambre_2"],"contactTest":{"email":"faux@example.invalid"}}' };
test('aucun message avant paiement confirmé ou sans hébergement',()=> {
 for(const variante of [{paye:0},{payment_intent_id:null},{details_json:null},{details_json:'{"lits":0,"chambres":[]}'}]) assert.deepEqual(notificationsRecette({...d,...variante},'2027-04-30'),[]);
});
test('acompte, montant, date et lien du dossier',()=>{
 const [confirmation,solde]=notificationsRecette(d,'2027-04-30');
 assert.match(confirmation.texte,/50,00/);
 assert.match(solde.texte,/150,00/);
 assert.match(solde.statut,/1 mai 2027/);
 assert.equal(new URL(solde.lien).searchParams.get('dossier'),d.id);
 assert.equal(new URL(solde.lien).searchParams.get('type'),'solde');
 assert.doesNotMatch(JSON.stringify([confirmation,solde]),/faux@example/);
 assert.equal(notificationsRecette(d,'2027-05-01')[1].statut,'Solde arrivé à échéance');
});
test('aucun rappel après solde payé, paiement intégral ou arrivée',()=>{
 assert.equal(notificationsRecette({...d,solde_paye:15000},'2027-05-02').length,1);
 assert.equal(notificationsRecette({...d,versement:20000,paye:20000},'2027-05-02').length,1);
 assert.equal(notificationsRecette(d,'2027-05-31').length,1);
});

test('formulation finale, bouton HTML et version texte', () => {
 const [confirmation, solde] = notificationsRecette(d, '2027-04-30');
 assert.match(confirmation.texte, /Acompte reçu/);
 assert.match(confirmation.html, /Voir ma réservation<\/a>/);
 assert.match(solde.texte, /au plus tard le 1 mai 2027/);
 assert.match(solde.html, /Régler mon solde<\/a>/);
 assert.match(solde.html, /&amp;type=solde/);
 assert.doesNotMatch(confirmation.html + solde.html, /faux@example/);
 const [total] = notificationsRecette({...d,paye:20000,versement:20000},'2027-04-30');
 assert.match(total.texte, /réglé intégralement/);
 assert.doesNotMatch(total.texte, /Échéance du solde/);
});

test('réponses dirigées vers le Gmail public de Chambalade',()=> {
 for (const message of notificationsRecette(d,'2027-04-30')) assert.equal(message.repondreA,'chambalade@gmail.com');
});

test('journal de vraie boîte séparé de la simulation, sans aucune coordonnée', () => {
 const source={...d,details_json:JSON.stringify({lits:1,notificationPrivee:'secret',notificationBoite:{confirmation:{etat:'accepte',code:'id-resend-prive'}},notificationRecette:{confirmation:{etat:'non_confirme'}}})};
 const [c,s]=notificationsRecette(source,'2027-05-01');
 assert.equal(c.envoi,'non_confirme');
 assert.equal(c.envoiBoite,'accepte');
 assert.equal(s.envoiBoite,null);
 assert.doesNotMatch(JSON.stringify([c,s]),/id-resend-prive|secret/);
 assert.equal(new URL(s.lien).searchParams.get('type'),'solde');
 assert.deepEqual(notificationsRecette({...source,details_json:'{"lits":1,"annule":1}'},'2027-05-01'),[]);
});
