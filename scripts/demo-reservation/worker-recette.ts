import { repartitionRecette, versionPolitique } from './politique-recette.mjs';
import { LIRE_STOCK, INSERER, VERROUILLER, conflitsStock } from './stock-recette.mjs';
import {membreGestion,remboursementStripe,cookieDossier,peutTesterDossier} from './refund-recette.mjs';

import { sejourSchema } from '../../src/lib/api/schemas';
import { ajouterJours, estDateValide } from '../../src/lib/reservation/dates';
import { devisRecette } from './devis-recette';
import { notificationsRecette } from './notifications-recette.mjs';
import { configurationRecette, autoriseRecette, transmettreRecette, adresseReelleRecette, cleBoiteRecette } from './resend-recette.mjs';
import { verifierEcheancesJ30 } from './solde-j30-recette.mjs';
const HOST='chambalade-reservation-demo.pages.dev';
const sessionRe=/^cs_test_[a-zA-Z0-9]{6,160}$/;
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const OUVERTURE='2027-05-01';
const stripeOrigin='https://api.stripe.com/v1/checkout/sessions';
const headers={'cache-control':'private, no-store','x-robots-tag':'noindex,nofollow','referrer-policy':'no-referrer'};
const reply=(body,status=200)=>Response.json(body,{status,headers});
const jour=(now)=> new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Paris', year:'numeric', month:'2-digit', day:'2-digit'}).format(now);
const boitesRecette=env=>[env.RESEND_RECETTE_BOITE,env.RESEND_RECETTE_BOITE_2].map(adresseReelleRecette).filter(Boolean);
const retrouverBoiteRecette=async(env,cfg,d)=>{
 const correspondance=JSON.parse(d.details_json??'null')?.notificationPrivee;
 if(!cfg||!correspondance)return null;
 for(const boite of boitesRecette(env))if(await cleBoiteRecette(boite,cfg.jeton)===correspondance)return boite;
 return null;
};
const paiementTotal=d=>d.paye+(d.solde_paye??0);
const aliasPublic=(d)=>{try{return JSON.parse(d.details_json??'null')?.nomTest??null;}catch{return null;}};
const partieAlias=(val)=>typeof val==='string'&&val.length<=100?val.normalize('NFC').trim().replace(/ +/g,' '):'';
const nomAlias=/^[\p{L}\p{M}][\p{L}\p{M} .’'\-]{0,59}$/u;
const champsDetail=d=>{
 const details=d.details_json?JSON.parse(d.details_json):null;
 if(!details)return {details:null,contactTest:null};
 const {contactTest,notificationRecette,notificationPrivee,notificationBoite,...sejour}=details;
 return {details:sejour,contactTest:contactTest??null};
};
const courant=(d)=>({id:d.id,versionPolitique:JSON.parse(d.details_json??'null')?.versionPolitique,langue:JSON.parse(d.details_json??'null')?.langue==='en'?'en':'fr',nomTest:aliasPublic(d),arrivee:d.arrivee,depart:d.depart,total:d.total,versement:d.versement,paye:paiementTotal(d),initialPaye:d.paye,soldePaye:d.solde_paye??0,solde:d.total-paiementTotal(d),echeance:d.echeance});
const selectDossiers='SELECT d.*, COALESCE(s.paye,0) AS solde_paye, s.payment_intent_id AS solde_payment_intent_id, s.session_id AS solde_session_id, s.cree AS solde_cree FROM dossiers_recette d LEFT JOIN soldes_recette s ON s.id = d.id';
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

function paiementVerifie(session,d,idSession){
 const p=session?.payment_intent;
 return verifierSession(session,d)&&session.id===idSession&&session.status==='complete'&&session.payment_status==='paid'
  &&p?.object==='payment_intent'&&p.livemode===false&&p.status==='succeeded'&&p.currency==='eur'
  &&p.amount===d.versement&&p.amount_received===d.versement&&/^pi_[a-zA-Z0-9]{6,160}$/.test(p.id);
}
async function verifierStockEnAttente(db,env,du,au){
 // On ne libère jamais une session tant que Stripe ne la déclare pas expirée et impayée.
 const {results}=await db.prepare(`SELECT id,versement,session_id FROM dossiers_recette
  WHERE paye=0 AND session_id IS NOT NULL AND details_json IS NOT NULL
  AND COALESCE(json_extract(details_json,'$.stockLibere'),0)=0
  AND arrivee<? AND depart>? AND cree<strftime('%Y-%m-%dT%H:%M:%fZ','now','-50 minutes')
  ORDER BY cree LIMIT 4`).bind(au,du).all();
 await Promise.all(results.map(async d=>{
  if(!sessionRe.test(d.session_id))return;
  try{
   const s=await stripe(env,'/'+d.session_id+'?expand%5B%5D=payment_intent');
   if(s.id!==d.session_id||!verifierSession(s,d))return;
   if(paiementVerifie(s,d,d.session_id)){
    await db.prepare('UPDATE dossiers_recette SET paye=versement,payment_intent_id=? WHERE id=? AND session_id=? AND paye=0').bind(s.payment_intent.id,d.id,d.session_id).run();
   }else if(s.status==='expired'&&s.payment_status==='unpaid'&&!s.payment_intent){
    await db.prepare("UPDATE dossiers_recette SET details_json=json_set(details_json,'$.stockLibere',1) WHERE id=? AND session_id=? AND paye=0").bind(d.id,d.session_id).run();
   }
  }catch{/* En cas de doute, le stock reste bloqué. */}
 }));
}

 async function envoyerNotificationRecette(db,cfg,d,type,m,envoiReel=false,planifie=false){
   const id=d.id;
   const cleBoite=envoiReel?await cleBoiteRecette(cfg.destinatairePrive,cfg.jeton):null;
   const chemin=(envoiReel?'$.notificationBoite.':'$.notificationRecette.')+type;
   const courantEnvoi=async()=>db.prepare('SELECT json_extract(details_json, ?) AS notification FROM dossiers_recette WHERE id = ?').bind(chemin,id).first();
   const claim=async()=>db.prepare(
    "UPDATE dossiers_recette SET details_json=json_set(details_json, ?, json(?)) WHERE id=? AND paye>0 AND COALESCE(json_extract(details_json, '$.annule'),0)=0 AND (json_extract(details_json, ?) IS NULL OR (json_extract(details_json, ?)='non_confirme' AND json_extract(details_json, ?)>?))"
    +(envoiReel? " AND json_extract(details_json,'$.notificationPrivee')=?"+(planifie?'':" AND (SELECT COUNT(*) FROM dossiers_recette recent WHERE recent.id<>dossiers_recette.id AND json_extract(recent.details_json,'$.notificationPrivee')=? AND json_extract(recent.details_json,?)>?)<4"):'')
    +(type==='solde'?' AND total>paye+COALESCE((SELECT paye FROM soldes_recette WHERE id=dossiers_recette.id),0) AND COALESCE((SELECT paye FROM soldes_recette WHERE id=dossiers_recette.id),0)=0':'')
   ).bind(chemin,JSON.stringify({etat:'en_cours',horodatage:new Date().toISOString()}),id,chemin,chemin+'.etat',chemin+'.horodatage',new Date(Date.now()-1800000).toISOString(),...(envoiReel?(planifie?[cleBoite]:[cleBoite,cleBoite,chemin+'.horodatage',new Date(Date.now()-1800000).toISOString()]):[])).run();
   const garde=await claim();
   if(garde.meta.changes!==1){
    const val=await courantEnvoi();
    const statut=val?.notification?JSON.parse(val.notification)?.etat:null;
    return statut==='accepte'?reply({statut,dejaEnregistre:true}):reply({statut:statut??'non_applicable',message:'Aucun renvoi automatique.'},409);
   }
   const ecrire=async(obj)=>db.prepare('UPDATE dossiers_recette SET details_json=json_set(details_json, ?, json(?)) WHERE id=?').bind(chemin,JSON.stringify({...obj,horodatage:new Date().toISOString()}),id).run();
   try{
    const code=await transmettreRecette(cfg,id,m,undefined,envoiReel);
    await ecrire({etat:'accepte',code});
    return reply({statut:'accepte'});
   }catch(e){
    const diagnostic=/^RESEND_HTTP_\d{3}$/.test(e?.message??'')?e.message:e?.name==='TypeError'?'TRANSPORT_TYPE_ERROR':'TRANSPORT_NON_CONFIRME';
    await ecrire({etat:'non_confirme'}).catch(()=>{});
    return reply({statut:'non_confirme',diagnostic,message:'Vérifiez Resend avant toute nouvelle tentative.'},502);
   }
 }

export default {async fetch(req,env){
 const u=new URL(req.url);
 const assets={'/recette-stripe/':'/stripe-form-source/','/recette-stripe/paiement/':'/stripe-ecran/','/recette-stripe/tableau/':'/stripe-ecran/','/recette-stripe/confirmation/':'/stripe-ecran/'};
 // Pages Access protège les aperçus de branche, pas l’adresse publique principale.
 const hostGestion=env.REFUND_ADMIN_HOST;
 const gestion=/^[a-z0-9-]+\.chambalade-reservation-demo\.pages\.dev$/.test(hostGestion??'')&&u.hostname===hostGestion;
 const anglais=u.pathname==='/recette-stripe/'&&u.searchParams.get('lang')==='en';
 const anglaisActif=u.hostname===HOST&&env.EN_BOOKING==='enabled';
 const page=anglais?'/stripe-form-en/':Object.hasOwn(assets,u.pathname)?assets[u.pathname]:null;
 if(!page&&!u.pathname.startsWith('/recette-stripe/api/'))return env.ASSETS.fetch(req);
 if(anglais&&!anglaisActif&&req.method==='GET'&&(u.hostname===HOST||u.hostname==='proposition-anglais.chambalade-reservation-demo.pages.dev'))return env.ASSETS.fetch(new Request(new URL(page,u.origin),{method:'GET'}));
 if((u.hostname!==HOST&&!gestion)||u.protocol!=='https:'||!env.DB_RECETTE||!/^(rk|sk)_test_[A-Za-z0-9]{12,200}$/.test(env.STRIPE_SANDBOX_KEY??''))return reply({message:'Bac à sable non configuré.'},503);
 if(gestion){
  if(!await membreGestion(req,env))return reply({message:'Accès de gestion requis.'},403);
  if(page&&u.pathname!=='/recette-stripe/tableau/')return reply({message:'Cet aperçu est réservé à la gestion.'},404);
 }
 if(page){
    const assetsUrl=new URL(page,u.origin);
    const raw=await env.ASSETS.fetch(new Request(assetsUrl, {method:'GET'}));
    if(!raw.ok)return raw;
    const csp=raw.headers.get('content-security-policy')??"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:";
    let html=await raw.text();
    if(anglais&&anglaisActif) html=html.replace(/ data-quote-preview="en"/,'').replace(/<p class="aide">English preview\.[\s\S]*?<\/p>/,'').replace(/(<button[^>]*\bid="envoyer"[^>]*?) hidden=""/,'$1').replace(/(<button[^>]*\bid="envoyer"[^>]*?) hidden(?=[\s>])/,'$1');
    html=html.replace(/connect-src 'none'/g,"connect-src 'self'");
    return new Response(html,{headers:{...headers,'content-type':'text/html; charset=utf-8','content-security-policy':csp.includes('connect-src')?csp.replace("connect-src 'none'","connect-src 'self'"):csp+"; connect-src 'self'"}});
 }
 const db=env.DB_RECETTE, route=u.pathname.slice('/recette-stripe/api/'.length);
 const trouver=async id=>uuid.test(id)?db.prepare(selectDossiers+' WHERE d.id = ?').bind(id).first():null;
 try{
  if(req.method==='POST'&&(req.headers.get('origin')!==u.origin||req.headers.get('sec-fetch-site')==='cross-site'))return reply({message:'Origine non autorisée.'},403);
  if(gestion&&!['planning','dossiers','dossier','remboursements'].includes(route))return reply({message:'Action non disponible dans la gestion.'},404);
  if(gestion&&req.method==='POST'&&route!=='remboursements')return reply({message:'Utilisez l’aperçu de réservation.'},405);
  if(req.method==='POST'&&route==='dossiers'){
   const raw=await req.text();if(raw.length>16000)return reply({message:'Demande trop longue.'},413);
   const donnees=JSON.parse(raw);
   if(donnees?.langue==='en'&&!anglaisActif)return reply({message:'English booking is not active.'},409);
   const alias=donnees?.aliasRecette;
   const nom=partieAlias(alias?.nom), prenom=partieAlias(alias?.prenom);
   if(!nomAlias.test(nom)||!nomAlias.test(prenom)||donnees?.contactRecette===undefined)return reply({message:'Saisissez un prénom et un nom, sans e-mail ni numéro.'},422);
   let contactTest, notificationPrivee=null;
   if(donnees?.contactRecette!==undefined){
    const c=donnees.contactRecette;
    if(c?.publicTest!==true)return reply({message:'Veuillez confirmer vos coordonnées.'},422);
    const email=typeof c?.email==='string'?c.email.trim():'';
    const autorisee=boitesRecette(env).find(x=>x===adresseReelleRecette(email));
    const configNotification=configurationRecette(env.RESEND_RECETTE_CONFIG);
    if(autorisee&&configNotification&&adresseReelleRecette(email)===autorisee)notificationPrivee=await cleBoiteRecette(autorisee,configNotification.jeton);
    const telephone=typeof c?.telephone==='string'?c.telephone.trim():'';
    const message=typeof c?.message==='string'?c.message.trim():'';
    const numero=telephone.replace(/[ .()-]/g,'').replace(/^\+33/,'0');
    if(!notificationPrivee)
     return reply({message:'Saisissez l’adresse e-mail associée à votre invitation.'},422);
    if(telephone&&(telephone.length>28||!/^0(?:19900|26191|35301|46571|53649|63998)\d{4}$/.test(numero)))
     return reply({message:'Laissez le numéro de téléphone vide pour continuer.'},422);
    if(message.length>350||/@|\d(?:[ -]?\d){7}/.test(message))
     return reply({message:'Le commentaire est limité à 350 caractères, sans adresse e-mail ni numéro de téléphone.'},422);
    contactTest={email:notificationPrivee?null:email,telephone:telephone||null,message:message||null};
   }
   const p=sejourSchema.safeParse(donnees);if(!p.success)return reply({message:'Séjour non reconnu en recette.'},422);
   const {devis,erreurs}=devisRecette(p.data);
   if(erreurs.length||!devis?.complet||!Number.isSafeInteger(devis.total_cents))return reply({message:'Une option reste à confirmer.',erreurs},422);
   const total=devis.total_cents;
   const {echeance,versement}=repartitionRecette(total,p.data.arrivee,jour(new Date()));
   if(versement<50||total>1000000)return reply({message:'Montant de test hors limites.'},422);
   const id=crypto.randomUUID();
   // Démo publique : seuls les champs de contact fictifs explicitement identifiés sont conservés.
   const details=JSON.stringify({
    versionPolitique,
    ...(alias!==undefined?{nomTest:prenom+' '+nom}:{}),
    ...(contactTest?{contactTest}:{}),
    ...(notificationPrivee?{notificationPrivee}:{}),
    langue:donnees.langue==='en'?'en':'fr',
    adultes:p.data.adultes,enfants:p.data.enfants,chevaux:p.data.chevaux,
    chambres:p.data.chambres,lits:p.data.litsDortoir,
    lignes:devis.lignes.map(l=>({id:l.id,unite:l.unite,quantite:l.quantite,montant:l.total_cents,date:l.date,repas:l.repas?.map(r=>({date:r.date,personnes:r.personnes}))})),
   });
   // L’aperçu en accès libre ne conserve que des dossiers fictifs. Limite globale, sans stocker d’IP.

   if(p.data.depart>ajouterJours(p.data.arrivee,62))return reply({message:'Séjour de test trop long.'},422);
   await verifierStockEnAttente(db,env,p.data.arrivee,p.data.depart);
   const cree=await db.prepare(INSERER).bind(p.data.arrivee,p.data.depart,OUVERTURE,id,total,versement,echeance,details).run();
   if(cree.meta.changes!==1){
    const sc=await db.prepare(LIRE_STOCK).bind(p.data.arrivee,p.data.depart,OUVERTURE).all();
    const conflits=conflitsStock(p.data,sc.results);
    return conflits.length?reply({message:'Modifiez l’hébergement ou les dates indiquées. Aucun paiement lancé.',
     erreurs:[...conflits,{code:'paiement_non_disponible',message:'Modifiez l’hébergement ou les dates indiquées. Aucun paiement lancé.'}]},409)
     :reply({message:'La limite de tests est atteinte. Réessayez plus tard ; aucun paiement n’a été lancé.'},429);
   }
   return Response.json({id,total,versement,echeance},{status:201,headers:{...headers,'set-cookie':await cookieDossier(env.STRIPE_SANDBOX_KEY,id)}});
  }

  if(req.method==='GET'&&route==='disponibilites'){
   const du=u.searchParams.get('du'),au=u.searchParams.get('au');
   if(!estDateValide(du??'')||!estDateValide(au??'')||au<=du||au>ajouterJours(du,62))return reply({message:'Plage de dates invalide.'},422);
   await verifierStockEnAttente(db,env,du,au);
   const {results}=await db.prepare(LIRE_STOCK).bind(du,au,OUVERTURE).all();
   return reply({paddocksVerifies:false,nuits:results.map(({nuit,...libres})=>({nuit,libres}))});
  }
  if(req.method==='GET'&&route==='planning'){
   const demande=u.searchParams.get('du');
   if(demande!==null&&!estDateValide(demande))return reply({message:'Date invalide.'},422);
   const aujourd=jour(new Date());
   const prochaine=demande===null?await db.prepare('SELECT MIN(arrivee) AS date FROM dossiers_recette WHERE paye>0 AND depart>=?').bind(aujourd).first():null;
   const ancre=demande??(prochaine?.date&&prochaine.date>aujourd?prochaine.date:aujourd);
   const decalage=(new Date(ancre+'T12:00:00Z').getUTCDay()+6)%7;
   const du=ajouterJours(ancre,-decalage), au=ajouterJours(du,6);
   const rows=await db.prepare('SELECT id,arrivee,depart,details_json FROM dossiers_recette WHERE paye>0 AND arrivee<=? AND depart>=? ORDER BY arrivee,id LIMIT 101').bind(au,du).all();
   return reply({du,au,aujourdhui:aujourd,tronque:rows.results.length>100,dossiers:rows.results.slice(0,100).map(d=>({
    id:d.id,nomTest:aliasPublic(d),arrivee:d.arrivee,depart:d.depart,details:champsDetail(d).details
   }))});
  }
  if(req.method==='GET'&&route==='dossiers'){
   const rows=await db.prepare(selectDossiers+' ORDER BY d.cree DESC LIMIT 50').all();
   return reply({dossiers:rows.results.map(courant)});
  }
  if(route==='notification-recette'||route==='echeances-recette'){
   const cfg=configurationRecette(env.RESEND_RECETTE_CONFIG);
   const jeton=req.headers.get('x-chambalade-recette');
   if(req.method!=='POST'||!cfg||!autoriseRecette(jeton,cfg.jeton))return reply({message:'Page introuvable.'},404);
   if(route==='echeances-recette'){
    const programme=u.searchParams.get('mode')==='boites-planifiees';
    const bilan=await verifierEcheancesJ30(db,new Date(),async(id,date)=>{
     const d=await trouver(id);
     const m=d&&d.echeance===date?notificationsRecette(d,date).find(x=>x.type==='solde'):null;
     if(!m)return 'ignore';
     const boite=programme?await retrouverBoiteRecette(env,cfg,d):null;
     if(programme&&!boite)return 'ignore';
     const r=await envoyerNotificationRecette(db,{...cfg,destinatairePrive:boite},d,'solde',m,programme,programme);
     if(r.status===502)return 'echec';
     const resultat=await r.json();
     return resultat.statut==='accepte'&&!resultat.dejaEnregistre?'accepte':'ignore';
    },(u.searchParams.get('mode')!=='execution'&&!programme)||u.searchParams.get('lecture')==='oui',programme);
    return reply(bilan);
   }
   const type=u.searchParams.get('type');
   if(type!=='confirmation'&&type!=='solde')return reply({message:'Notification inconnue.'},422);
   const id=u.searchParams.get('dossier')??'';
   const d=await trouver(id);
   if(!d)return reply({message:'Dossier introuvable.'},404);
   // Le rappel de recette est exécuté à la date J−30 du dossier, jamais à une date fournie par le client.
   const date=type==='solde'?d.echeance:jour(new Date());
   const m=notificationsRecette(d,date).find(x=>x.type===type);
   if(!m)return reply({message:'Aucune notification applicable à ce dossier.'},409);
   const envoiReel=u.searchParams.get('boite')==='oui';
   const boite=envoiReel?await retrouverBoiteRecette(env,cfg,d):null;
   if(envoiReel&&!boite)return reply({message:'Pas de boîte autorisée pour ce dossier.'},409);
   return envoyerNotificationRecette(db,{...cfg,destinatairePrive:boite},d,type,m,envoiReel);
  }

  const id=u.searchParams.get('dossier')??'';
  const d=await trouver(id);if(!d)return reply({message:'Dossier de test introuvable.'},404);
  if(req.method==='GET'&&route==='dossier'){
   const notifications=notificationsRecette(d,jour(new Date()));
   const c=notifications.find(m=>m.type==='confirmation');
   const cfg=configurationRecette(env.RESEND_RECETTE_CONFIG);
   const confirmationARenvoyer=Boolean(!gestion&&c&&(!c.envoiBoite||c.envoiBoite==='non_confirme')&&cfg&&await peutTesterDossier(req,env.STRIPE_SANDBOX_KEY,id)&&await retrouverBoiteRecette(env,cfg,d));
   return reply({...courant(d),...champsDetail(d),notifications,confirmationARenvoyer});
  }
  if(req.method==='POST'&&route==='confirmation-email'){
   if(!await peutTesterDossier(req,env.STRIPE_SANDBOX_KEY,id))return reply({message:'Ouvrez la confirmation dans le navigateur utilisé pour réserver.'},403);
   const cfg=configurationRecette(env.RESEND_RECETTE_CONFIG);
   const boite=await retrouverBoiteRecette(env,cfg,d);
   const m=notificationsRecette(d,jour(new Date())).find(x=>x.type==='confirmation');
   if(!cfg||!boite||!m)return reply({message:'L’e-mail n’est pas disponible pour cette réservation.'},409);
   return envoyerNotificationRecette(db,{...cfg,destinatairePrive:boite},d,'confirmation',m,true);
  }


  if(route==='remboursements'){
   if(!gestion&&!await peutTesterDossier(req,env.STRIPE_SANDBOX_KEY,id))return reply({message:'Pour essayer un remboursement, crée un dossier de test dans ce navigateur.'},403);
   if(!/^rk_test_[A-Za-z0-9]{12,200}$/.test(env.STRIPE_REFUND_SANDBOX_KEY??''))return reply({message:'Le remboursement Stripe Sandbox n’est pas encore connecté.'},503);
   if(!d.paye)return reply({message:'Aucun paiement confirmé pour ce dossier.'},409);
   const transport=remboursementStripe(env);
   const paiements=[['initial','Premier paiement',d.payment_intent_id,d.paye],['solde','Solde',d.solde_payment_intent_id,d.solde_paye]].filter(x=>x[3]>0);
   if(req.method==='GET'){
    const vue=await Promise.all(paiements.map(async ([phase,titre,pi,cents])=>{
     const x=await transport.lire(pi,cents);
     return {phase,titre,encaisse:x.encaisse,max:x.max,historique:x.historique};
    }));
    return reply({paiements:vue});
   }
   if(req.method==='POST'){
    if(req.headers.get('content-type')!=='application/json')return reply({message:'Format non autorisé.'},415);
    const raw=await req.text();if(raw.length>1024)return reply({message:'Demande trop longue.'},413);
    const data=JSON.parse(raw);
    const p=paiements.find(x=>x[0]===data.phase);
    if(!p||data.confirme!==true||!uuid.test(data.action??'')||!Number.isSafeInteger(data.cents)||data.cents<1||data.cents>p[3])
     return reply({message:'Montant ou confirmation non valide.'},422);
    const x=await transport.lire(p[2],p[3]);
    const r=await transport.lancer(x,{cents:data.cents,action:data.action,dossier:id});
    return reply({remboursement:r});
   }
   return reply({message:'Méthode non autorisée.'},405);
  }

  const phase=u.searchParams.get('type')??'initial';
  if(!['initial','solde'].includes(phase))return reply({message:'Type de règlement inconnu.'},422);
  const solde=phase==='solde';
  const montant=solde?d.total-d.versement:d.versement;
  if(solde&&(d.paye!==d.versement||montant<50))return reply({message:'Il n’y a pas de solde payable sur ce dossier.'},409);
  const attendu={id,versement:montant};
  if(req.method==='POST'&&route==='demarrer'){
   if(solde?d.solde_paye>0:d.paye>0)return reply({message:'Ce règlement est déjà effectué.'},409);
   let cree=d.cree;
   if(solde){
    await db.prepare('INSERT OR IGNORE INTO soldes_recette (id) VALUES (?)').bind(id).run();
    const ligne=await db.prepare('SELECT cree,paye FROM soldes_recette WHERE id = ?').bind(id).first();
    if(ligne.paye)return reply({message:'Ce règlement est déjà effectué.'},409);
    cree=ligne.cree;
   }
   if(Date.now()-Date.parse(cree)>12*60*60*1000)return reply({message:'La session de test a expiré.'},409);

   const deja=solde?d.solde_session_id:d.session_id;
   if(!solde&&!deja){
    const r=await db.prepare(VERROUILLER).bind(id).run();
    if(r.meta.changes!==1)return reply({message:'Le délai de réservation est dépassé. Choisissez à nouveau un hébergement disponible.'},409);
   }
   const params=new URLSearchParams({
    mode:'payment','allowed_payment_method_types[0]':'card', client_reference_id:id,
    'line_items[0][price_data][currency]':'eur','line_items[0][price_data][unit_amount]':String(montant),
    'line_items[0][price_data][product_data][name]':courant(d).langue==='en'?(solde?'Chambalade · Balance for your stay':d.versement===d.total?'Chambalade · Payment for your stay':'Chambalade · Booking deposit'):solde?'Chambalade · Solde du séjour':d.versement===d.total?'Chambalade · Paiement du séjour':'Chambalade · Acompte du séjour','line_items[0][quantity]':'1',
    'branding_settings[display_name]':'Chambalade','branding_settings[background_color]':'#f7f2e9',
    'branding_settings[button_color]':'#394c34','branding_settings[border_style]':'rounded',
    locale:JSON.parse(d.details_json??'null')?.langue==='en'?'en':'fr',
    success_url:u.origin+'/recette-stripe/api/retour?dossier='+id+(solde?'&type=solde':'')+'&session_id={CHECKOUT_SESSION_ID}',
    cancel_url:u.origin+'/recette-stripe/paiement/?dossier='+id+(solde?'&type=solde':'')+(courant(d).langue==='en'?'&lang=en':'')+'&annule=1',
   });
   // L’ancienne clé reste utilisée pour le premier paiement ; le solde en a une distincte.
   const cle=solde?'chambalade-recette-solde-'+id:'chambalade-recette-'+id;
   if(!solde&&!deja)params.set('expires_at',String(Math.floor(Date.parse(cree)/1000)+50*60));
   const s=deja?await stripe(env,'/'+deja):await stripe(env,'',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded','idempotency-key':cle},body:params.toString()});
   if(!verifierSession(s,attendu)||s.status!=='open'||s.payment_status!=='unpaid')return reply({message:'Cette session n’est plus payable. Retournez au formulaire pour vérifier les disponibilités.'},409);
   const url=new URL(s.url);
   if(url.origin!=='https://checkout.stripe.com'||url.username||url.password||!['/c/pay/'+s.id,'/g/pay/'+s.id].includes(url.pathname))throw Error('Unexpected checkout URL');
   const table=solde?'soldes_recette':'dossiers_recette';
   const r=await db.prepare('UPDATE '+table+' SET session_id = ? WHERE id = ? AND (session_id IS NULL OR session_id = ?) AND paye = 0').bind(s.id,id,s.id).run();
   if(r.meta.changes!==1)throw Error('Conflicting session');
   return reply({checkout:url.href});
  }
  if(req.method==='GET'&&route==='retour'){
   const sid=u.searchParams.get('session_id')??'';
   if(!sessionRe.test(sid)||(solde?d.solde_session_id:d.session_id)!==sid)return reply({message:'Retour inconnu.'},409);
   const s=await stripe(env,'/'+sid+'?expand%5B%5D=payment_intent');
   const p=s.payment_intent;
   if(!paiementVerifie(s,attendu,sid))return reply({message:'Aucun paiement confirmé.'},409);
   if(solde)await db.prepare('UPDATE soldes_recette SET paye = ?, payment_intent_id = ? WHERE id = ? AND session_id = ? AND paye = 0').bind(montant,p.id,id,sid).run();
   else await db.prepare('UPDATE dossiers_recette SET paye = versement, payment_intent_id = ? WHERE id = ? AND session_id = ? AND paye = 0').bind(p.id,id,sid).run();
   if(!solde&&JSON.parse(d.details_json??'null')?.notificationPrivee){
    const config=configurationRecette(env.RESEND_RECETTE_CONFIG);
    const boite=await retrouverBoiteRecette(env,config,d);
    if(config&&boite){
     try {
      const actualise=await trouver(id);
      const m=actualise&&notificationsRecette(actualise,jour(new Date())).find(x=>x.type==='confirmation');
      if(m)await envoyerNotificationRecette(db,{...config,destinatairePrive:boite},actualise,'confirmation',m,true);
     } catch {/* La confirmation de paiement reste disponible même si l’e-mail échoue. */}
    }
   }
   return new Response(null,{status:303,headers:{...headers,location:'/recette-stripe/confirmation/?dossier='+id+(courant(d).langue==='en'?'&lang=en':'')}});
  }
  return reply({message:'Page introuvable.'},404);
 }catch{return reply({message:'Le bac à sable n’a pas confirmé cette action.'},422);}
}};

