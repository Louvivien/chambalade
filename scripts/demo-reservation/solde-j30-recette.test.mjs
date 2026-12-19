import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { dateEcheancesParis, verifierEcheancesJ30 } from './solde-j30-recette.mjs';
function fixtures() {
 const db=new DatabaseSync(':memory:');
 db.exec(`CREATE TABLE dossiers_recette(id TEXT, echeance TEXT, arrivee TEXT, paye INTEGER, versement INTEGER, total INTEGER, payment_intent_id TEXT, details_json TEXT);
 CREATE TABLE soldes_recette(id TEXT, paye INTEGER);`);
 const base={echeance:'2027-05-01',arrivee:'2027-05-31',paye:50,versement:50,total:200,pi:'pi_test',details:'{"lits":1,"chambres":[]}'};
 const add=(id,change={})=>{const x={...base,...change};db.prepare('INSERT INTO dossiers_recette VALUES (?,?,?,?,?,?,?,?)').run(id,x.echeance,x.arrivee,x.paye,x.versement,x.total,x.pi,x.details);};
 add('ok');add('pas-encore',{echeance:'2027-05-02'});add('impaye',{paye:0});add('avec-solde'); db.exec("INSERT INTO soldes_recette VALUES ('avec-solde',150);");
 add('sans-solde',{versement:200,paye:200});add('annule',{details:'{"lits":1,"annule":1}'});
 add('deja',{details:'{"lits":1,"notificationRecette":{"solde":{"etat":"accepte"}}}'});
 add('sans-lit',{details:'{"lits":0,"chambres":[]}'});add('sans-stripe',{pi:null});
 return { database: { prepare: (sql)=>({bind:(...args)=>({all:async()=>({results:db.prepare(sql).all(...args)})})}) }, db };
}
test('J−30 bascule à minuit à Paris, pas à minuit UTC',()=>{
 assert.equal(dateEcheancesParis(new Date('2027-04-30T21:59:59Z')), '2027-04-30');
 assert.equal(dateEcheancesParis(new Date('2027-04-30T22:00:00Z')), '2027-05-01');
});
test('aucun envoi en lecture seule ou avant J−30 ; un seul dossier éligible le jour prévu',async()=>{
 const {database,db}=fixtures(); try {
 const appels=[];
 const envoyer=async(id,date)=>{appels.push([id,date]);db.exec("UPDATE dossiers_recette SET details_json=json_set(details_json,'$.notificationRecette.solde',json('{\"etat\":\"accepte\"}')) WHERE id='ok'");return 'accepte';};
 const avant=await verifierEcheancesJ30(database,new Date('2027-04-30T21:59:59Z'),envoyer,false);assert.equal(avant.dossiersEligibles,0);
 const date=new Date('2027-04-30T22:00:00Z');
 const prevision=await verifierEcheancesJ30(database,date,envoyer);assert.equal(prevision.dossiersEligibles,1);assert.deepEqual(appels,[]);
 const resultat=await verifierEcheancesJ30(database,date,envoyer,false);assert.equal(resultat.acceptes,1);assert.deepEqual(appels,[['ok','2027-05-01']]);
 assert.equal((await verifierEcheancesJ30(database,date,envoyer,false)).dossiersEligibles,0);
 }finally{db.close();}
});

test('planification réelle limitée aux boîtes autorisées du jour, indépendante de la simulation',async()=>{
 const {database,db}=fixtures();
 try {
  db.exec("UPDATE dossiers_recette SET details_json=json_set(details_json,'$.notificationPrivee','hmac') WHERE id IN ('deja','pas-encore')");
  const appels=[];
  const now=new Date('2027-05-01T08:00:00Z');
  assert.equal((await verifierEcheancesJ30(database,now,async()=>assert.fail('lecture seule'),true,true)).dossiersEligibles,1);
  await verifierEcheancesJ30(database,now,async id=>{appels.push(id);return 'accepte';},false,true);
  assert.deepEqual(appels,['deja']);
  db.exec("UPDATE dossiers_recette SET details_json=json_set(details_json,'$.notificationBoite.solde',json_object('etat','accepte')) WHERE id='deja'");
  assert.equal((await verifierEcheancesJ30(database,now,async()=>assert.fail('déjà envoyé'),false,true)).dossiersEligibles,0);
 }finally{db.close();}
});
