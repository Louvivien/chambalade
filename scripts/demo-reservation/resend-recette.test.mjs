
import test from 'node:test';
import assert from 'node:assert/strict';
import { configurationRecette, autoriseRecette, transmettreRecette, adresseReelleRecette, cleBoiteRecette } from './resend-recette.mjs';
test('configuration restreinte et jeton exact',()=>{
 const jeton='a'.repeat(64),cle='re_'+'z'.repeat(25);
 assert.equal(configurationRecette('oops'),null);
 assert.ok(autoriseRecette(jeton,configurationRecette(JSON.stringify({jeton,cle})).jeton));
 assert.equal(autoriseRecette('b'.repeat(64),jeton),false);
});
test('destinataire de simulation imposé et clé de dédoublonnage stable',async()=>{
 const id='aa000000-0000-0000-0000-000000000000';
 const f=async (url, opts)=>{
  assert.equal(url,'https://api.resend.com/emails');
  assert.equal(opts.headers['idempotency-key'],'chambalade-recette/'+id+'/solde');
  assert.deepEqual(JSON.parse(opts.body).to,['delivered+chambalade-j30@resend.dev']);
  return Response.json({id});
 };
 assert.equal(await transmettreRecette({cle:'test'},id,{type:'solde',sujet:'Sujet',texte:'Texte',to:'nobody@example.invalid'},f),id);
 await assert.rejects(transmettreRecette({cle:'test'},id,{type:'__proto__'},f));
 await assert.rejects(transmettreRecette({cle:'test'},id,{type:'solde'},async()=>Response.json({}, {status:500})));
});

test('un vrai envoi utilise uniquement la boîte configurée et une clé séparée', async () => {
 const id='aa000000-0000-0000-0000-000000000000';
 const msg={type:'confirmation',sujet:'Confirmation',texte:'Texte',to:'autre@exemple.fr'};
 assert.equal(adresseReelleRecette('camille@example.invalid'),null);
 assert.equal(adresseReelleRecette('test@exemple.fr,autre@exemple.fr'),null);
 await assert.rejects(transmettreRecette({},id,msg,async()=>assert.fail('Appel non autorisé'),true));
 await transmettreRecette({cle:'test',destinatairePrive:' Test@exemple.fr '},id,msg,async(_url,opts)=>{
  const body=JSON.parse(opts.body);
  assert.deepEqual(body.to,['test@exemple.fr']);
  assert.deepEqual(body.reply_to,['chambalade@gmail.com']);
  assert.equal(body.subject,'Confirmation');
  assert.equal(body.text,'Texte');
  assert.equal(opts.headers['idempotency-key'],'chambalade-recette-boite/'+id+'/confirmation');
  return Response.json({id});
 },true);
});

test('un dossier est lié à une seule boîte sans conserver son adresse',async()=>{
 const secret='a'.repeat(64), a=await cleBoiteRecette('test@exemple.fr',secret);
 assert.match(a,/^[a-f0-9]{64}$/);
 assert.equal(a,await cleBoiteRecette('test@exemple.fr',secret));
 assert.notEqual(a,await cleBoiteRecette('autre@exemple.fr',secret));
});
