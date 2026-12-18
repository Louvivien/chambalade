
'use strict';
const p=document.querySelector('#stripe-recette');
const prefix='/recette-stripe/api/';
const id=new URL(location.href).searchParams.get('dossier');
const eur=n=>new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'}).format(n/100);
const df=d=>new Intl.DateTimeFormat('fr-FR',{dateStyle:'long',timeZone:'UTC'}).format(new Date(d+'T12:00:00Z'));
function elt(tag,txt='',cls){const e=document.createElement(tag);e.textContent=txt;if(cls)e.className=cls;return e}
function a(to,txt){const el=elt('a',txt);el.href=to;return el}
function dt(list,title,val){const row=elt('div');row.append(elt('dt',title),elt('dd',val));list.append(row)}
async function charger(type, opts={}){
 const r=await fetch(prefix+type,opts);
 const data=await r.json().catch(()=>({}));
 if(!r.ok)throw Error(data.message??'Ce test n’a pas pu continuer.');
 return data;
}
function recap(d,dashboard){
 const recap=elt('section','','panel recap'), infos=elt('dl');
 dt(infos,'Séjour',df(d.arrivee)+' → '+df(d.depart));
 dt(infos,'Total',eur(d.total)); dt(infos,dashboard?'Encaissé dans Stripe Sandbox':'À régler maintenant',eur(dashboard?d.paye:d.versement));
 dt(infos,'Solde restant',eur(dashboard?d.solde:d.total-d.versement));
 recap.append(elt('h2','Dossier '+d.id.slice(0,8).toUpperCase()),infos);
 return recap;
}
async function afficher(){
 if(location.pathname.endsWith('/tableau/')){
  p.append(elt('h1','Tableau de bord Stripe de test'),elt('p','Dossiers de test enregistrés sur le serveur. Aucun client ni débit réel.','lead'));
  const r=id?{dossiers:[await charger('dossier?dossier='+encodeURIComponent(id))]}:await charger('dossiers');
  for(const d of r.dossiers){p.append(recap(d,true));}
  if(!r.dossiers.length)p.append(elt('p','Aucun dossier de test pour le moment.'));
  if(id)p.append(a('/recette-stripe/tableau/','Voir tous les dossiers de test'));
 } else {
  const d=await charger('dossier?dossier='+encodeURIComponent(id));
  p.append(elt('h1',d.paye?'Paiement confirmé':d.versement===d.total?'Régler votre séjour':'Régler votre acompte'));
  const grille=elt('div','','layout'), actions=elt('section','','panel pay'), btn=elt('button','Continuer vers le paiement Stripe');
  actions.append(elt('h2','Paiement sécurisé de test'));
  if(!d.paye){
   actions.append(elt('p','Le formulaire Stripe propose la carte bancaire, et Apple Pay ou Google Pay sur les appareils compatibles.'),btn,
    elt('p','Carte fictive : 4242 4242 4242 4242 · Date future · CVC 123','note'),
    elt('p','N’utilisez cette carte que si Stripe indique que vous êtes en mode test. Apple Pay et Google Pay utilisent le portefeuille de votre appareil.','note'));
   btn.addEventListener('click',async()=>{btn.disabled=true;try{
    const r=await charger('demarrer?dossier='+encodeURIComponent(id),{method:'POST'});
    location.assign(r.checkout);
   }catch(e){actions.append(elt('p',e.message));btn.disabled=false}});
  }
  actions.append(a('/recette-stripe/tableau/?dossier='+d.id,'Voir ce dossier dans le tableau de bord'));
  grille.append(actions,recap(d,false));
  p.append(grille);
 }
 p.append(a('/recette-stripe/','Revenir au formulaire de test'));
}
afficher().catch(e=>p.append(elt('p',e.message)));

