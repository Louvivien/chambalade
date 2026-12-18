
import test from 'node:test';
import assert from 'node:assert/strict';
import { configurationRecette, autoriseRecette, transmettreRecette } from './resend-recette.mjs';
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
