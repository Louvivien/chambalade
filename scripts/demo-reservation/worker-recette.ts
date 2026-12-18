
import { sejourSchema } from '../../src/lib/api/schemas';
import { ajouterJours } from '../../src/lib/reservation/dates';
import { devisRecette } from './devis-recette';
const HOST='chambalade-reservation-demo.pages.dev';
const sessionRe=/^cs_test_[a-zA-Z0-9]{6,160}$/;
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const stripeOrigin='https://api.stripe.com/v1/checkout/sessions';
const headers={'cache-control':'private, no-store','x-robots-tag':'noindex,nofollow','referrer-policy':'no-referrer'};
const reply=(body,status=200)=>Response.json(body,{status,headers});
const jour=(now)=> new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris', year:'numeric', month:'2-digit', day:'2-digit'}).format(now);
const courant=(d)=>({id:d.id,arrivee:d.arrivee,depart:d.depart,total:d.total,versement:d.versement,paye:d.paye,solde:d.total-d.paye,echeance:d.echeance});
export function verifierSession(s,d){
 return s?.object==='checkout.session'&&s.livemode===false&&s.mode==='payment'&&
  sessionRe.test(s.id)&&s.client_reference_id===d.id&&s.amount_total===d.versement&&s.currency==='eur';
}
async function stripe(env,path='',options={}){
 const r=await fetch(stripeOrigin+path,{...options,redirect:'manual',headers:{...options.headers,authorization:'Bearer '+env.STRIPE_SANDBOX_KEY}});
 if(!r.ok){
  const payload=await r.json().catch(()=>({}));
  const safe=x=>typeof x==='string'&&/^[a-zA-Z0-9_\[\].-]{1,100}$/.test(x)?x:'inconnu';
  throw Error('stripe:'+r.status+':'+safe(payload.error?.code)+':'+safe(payload.error?.param));
 }
 return r.json();
}
export default {async fetch(req,env){
 const u=new URL(req.url);
 const assets={'/recette-stripe/':'/stripe-form-source/','/recette-stripe/paiement/':'/stripe-ecran/','/recette-stripe/tableau/':'/stripe-ecran/','/recette-stripe/confirmation/':'/stripe-ecran/'};
 const page=Object.hasOwn(assets,u.pathname)?assets[u.pathname]:null;
 if(!page&&!u.pathname.startsWith('/recette-stripe/api/'))return env.ASSETS.fetch(req);
 if(u.hostname!==HOST||u.protocol!=='https:'||!env.DB_RECETTE||!/^(rk|sk)_test_[A-Za-z0-9]{12,200}$/.test(env.STRIPE_SANDBOX_KEY??''))return reply({message:'Bac à sable non configuré.'},503);
 if(page){
    const assetsUrl=new URL(page,u.origin);
    const raw=await env.ASSETS.fetch(new Request(assetsUrl, {method:'GET'}));
    if(!raw.ok)return raw;
    const csp=raw.headers.get('content-security-policy')??"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:";
    let html=await raw.text();
    html=html.replace(/connect-src 'none'/g,"connect-src 'self'");
    return new Response(html,{headers:{...headers,'content-type':'text/html; charset=utf-8','content-security-policy':csp.includes('connect-src')?csp.replace("connect-src 'none'","connect-src 'self'"):csp+"; connect-src 'self'"}});
 }
 const db=env.DB_RECETTE, route=u.pathname.slice('/recette-stripe/api/'.length);
 const trouver=async id=>uuid.test(id)?db.prepare('SELECT * FROM dossiers_recette WHERE id = ?').bind(id).first():null;
 try{
  if(req.method==='POST'&&(req.headers.get('origin')!==u.origin||req.headers.get('sec-fetch-site')==='cross-site'))return reply({message:'Origine non autorisée.'},403);
  if(req.method==='POST'&&route==='dossiers'){
   const raw=await req.text();if(raw.length>16000)return reply({message:'Demande trop longue.'},413);
   const p=sejourSchema.safeParse(JSON.parse(raw));if(!p.success)return reply({message:'Séjour non reconnu en recette.'},422);
   const {devis,erreurs}=devisRecette(p.data);
   if(erreurs.length||!devis?.complet||!Number.isSafeInteger(devis.total_cents))return reply({message:'Une option reste à confirmer.',erreurs},422);
   const echeance=ajouterJours(p.data.arrivee,-30),total=devis.total_cents;
   const versement=jour(new Date())>=echeance?total:Math.floor((total+2)/4);
   if(versement<50||total>1000000)return reply({message:'Montant de test hors limites.'},422);
   const id=crypto.randomUUID();
   // Cette fiche publique de recette ne stocke ni contact ni commentaire.
   const details=JSON.stringify({
    adultes:p.data.adultes,enfants:p.data.enfants,chevaux:p.data.chevaux,
    chambres:p.data.chambres,lits:p.data.litsDortoir,
    lignes:devis.lignes.map(l=>({id:l.id,unite:l.unite,quantite:l.quantite,montant:l.total_cents,date:l.date,repas:l.repas?.map(r=>({date:r.date,personnes:r.personnes}))})),
   });
   // L’aperçu en accès libre ne conserve que des dossiers fictifs. Limite globale, sans stocker d’IP.
   const cree=await db.prepare(`INSERT INTO dossiers_recette (id, arrivee, depart, total, versement, echeance, details_json)
    SELECT ?, ?, ?, ?, ?, ?, ?
    WHERE (SELECT COUNT(*) FROM dossiers_recette WHERE cree >= strftime('%Y-%m-%dT%H:%M:%fZ','now','-24 hours')) < 40
      AND (SELECT COUNT(*) FROM dossiers_recette WHERE cree >= strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 minute')) < 8`).bind(id,p.data.arrivee,p.data.depart,total,versement,echeance,details).run();
   if(cree.meta.changes!==1)return reply({message:'La limite de tests est atteinte. Réessayez plus tard ; aucun paiement n’a été lancé.'},429);
   return reply({id,total,versement,echeance},201);
  }
  if(req.method==='GET'&&route==='dossiers'){
   const rows=await db.prepare('SELECT * FROM dossiers_recette ORDER BY cree DESC LIMIT 50').all();
   return reply({dossiers:rows.results.map(courant)});
  }
  const id=u.searchParams.get('dossier')??'';
  const d=await trouver(id);if(!d)return reply({message:'Dossier de test introuvable.'},404);
  if(req.method==='GET'&&route==='dossier')return reply({...courant(d),details:d.details_json?JSON.parse(d.details_json):null});
  if(req.method==='POST'&&route==='demarrer'){
   if(d.paye||Date.now()-Date.parse(d.cree)>12*60*60*1000)return reply({message:'Dossier réglé ou expiré.'},409);
   const params=new URLSearchParams({
    mode:'payment','allowed_payment_method_types[0]':'card', client_reference_id:id,
    'line_items[0][price_data][currency]':'eur','line_items[0][price_data][unit_amount]':String(d.versement),
    'line_items[0][price_data][product_data][name]':'Chambalade · Paiement de test','line_items[0][quantity]':'1',
    'branding_settings[display_name]':'Chambalade','branding_settings[background_color]':'#f7f2e9',
    'branding_settings[button_color]':'#394c34','branding_settings[border_style]':'rounded',
    success_url:u.origin+'/recette-stripe/api/retour?dossier='+id+'&session_id={CHECKOUT_SESSION_ID}',
    cancel_url:u.origin+'/recette-stripe/paiement/?dossier='+id+'&annule=1',
   });
   const s=await stripe(env,'',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded','idempotency-key':'chambalade-recette-'+id},body:params.toString()});
   if(!verifierSession(s,d)||s.status!=='open'||s.payment_status!=='unpaid')throw Error('Inconsistent sandbox session');
   const url=new URL(s.url);
   if(url.origin!=='https://checkout.stripe.com'||url.username||url.password||!['/c/pay/'+s.id,'/g/pay/'+s.id].includes(url.pathname))throw Error('Unexpected checkout URL');
   const r=await db.prepare('UPDATE dossiers_recette SET session_id = ? WHERE id = ? AND (session_id IS NULL OR session_id = ?) AND paye = 0').bind(s.id,id,s.id).run();
   if(r.meta.changes!==1)throw Error('Conflicting session');
   return reply({checkout:url.href});
  }
  if(req.method==='GET'&&route==='retour'){
   const sid=u.searchParams.get('session_id')??'';
   if(!sessionRe.test(sid)||d.session_id!==sid)return reply({message:'Retour inconnu.'},409);
   const s=await stripe(env,'/'+sid+'?expand%5B%5D=payment_intent');
   const p=s.payment_intent;
   if(!verifierSession(s,d)||s.id!==sid||s.status!=='complete'||s.payment_status!=='paid'||
     p?.object!=='payment_intent'||p.livemode!==false||p.status!=='succeeded'||p.currency!=='eur'||
     p.amount!==d.versement||p.amount_received!==d.versement||!/^pi_[a-zA-Z0-9]{6,160}$/.test(p.id))return reply({message:'Aucun paiement confirmé.'},409);
   await db.prepare('UPDATE dossiers_recette SET paye = versement, payment_intent_id = ? WHERE id = ? AND session_id = ? AND paye = 0').bind(p.id,id,sid).run();
   return new Response(null,{status:303,headers:{...headers,location:'/recette-stripe/confirmation/?dossier='+id}});
  }
  return reply({message:'Page introuvable.'},404);
 }catch{return reply({message:'Le bac à sable n’a pas confirmé cette action.'},422);}
}};

