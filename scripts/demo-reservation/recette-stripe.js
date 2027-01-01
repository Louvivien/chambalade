import { reglesRecette, dateParisRecette, estimerRemboursementRecette, versionPolitique } from './politique-recette.mjs';

'use strict';
const p=document.querySelector('#stripe-recette');
const prefix='/recette-stripe/api/';
const origineClient='https://chambalade-reservation-demo.pages.dev';
const id=new URL(location.href).searchParams.get('dossier');
let anglais=false;
const tr=(fr,en)=>anglais?en:fr;
const chargerLangue=d=>{if(location.pathname.endsWith('/tableau/'))return;anglais=d.langue==='en';document.documentElement.lang=anglais?'en':'fr';if(anglais){const m=document.querySelector('.mast span');if(m)m.textContent='Equestrian guesthouse · Roybon';const marque=document.querySelector('.mast a.brand');if(marque)marque.href=vitrine+'en/';}};
const suffixeLangue=()=>anglais?'&lang=en':'';
const eur=n=>new Intl.NumberFormat(tr('fr-FR','en-GB'),{style:'currency',currency:'EUR'}).format(n/100);
const df=d=>new Intl.DateTimeFormat(tr('fr-FR','en-GB'),{dateStyle:'long',timeZone:'UTC'}).format(new Date(d+'T12:00:00Z'));
function elt(tag,txt='',cls){const e=document.createElement(tag);e.textContent=txt;if(cls)e.className=cls;return e}
function a(to,txt){const el=elt('a',txt);el.href=to;return el}
function dt(list,title,val){const row=elt('div');row.append(elt('dt',title),elt('dd',val));list.append(row)}
async function charger(type, opts={}){
 const r=await fetch(prefix+type,opts);
 const data=await r.json().catch(()=>({}));
 if(!r.ok)throw Error(data.message??'Impossible de poursuivre pour le moment.');
 return data;
}
const nomChambre={chambre_privee:'Chambre 3',chambre_2:'Chambre 2',chambre_3:'Chambre 1'};
const postes={
 dortoir:'Lit en dortoir',draps_dortoir:'Linge de lit',chambre_privee:'Chambre avec salle de bain privée',chambre_partagee:'Chambre avec sanitaires partagés',
 petit_dejeuner:'Petit-déjeuner',pique_nique:'Pique-nique',dejeuner:'Déjeuner sur place',diner:'Dîner',
 cheval:'Paddock et foin',chiens:'Chien en chambre',serviettes:'Serviette de bain',aliment_cheval:'Aliment pour cheval',
 taxe_sejour:'Taxe de séjour',courses_roybon:'Livraison depuis Roybon',courses_intermarche:'Livraison de courses',bagages:'Transfert de bagages',
 carriere:'Location de la carrière',ptv:'Location du PTV',forfait_resident:'Forfait gîte : accès carrière et PTV',
 initiation_carriere:'Initiation en carrière',initiation_balade:'Initiation en balade',balade:'Balade encadrée',rando_journee:'Randonnée à cheval',
 trottinette_1h:'Trottinette électrique · 1 h',trottinette_2h:'Trottinette électrique · 2 h',trec_journee:'Journée TREC',trec_weekend:'Week-end TREC',
};

const prenomsTest=['Camille','Sacha','Lou','Noa','Charlie','Alix','Robin','Sam','Dorian','Nora','Ariel','Morgan'];
const famillesTest=['Exemple','Démo','Échantillon','Fictif'];

function nomPublic(d){
 return typeof d.nomTest==='string' && d.nomTest ? d.nomTest : '';
}
function nomDossier(d){
 const alias=nomPublic(d);if(alias)return alias;
 const a=parseInt(d.id.slice(0,8),16);
 return prenomsTest[a%prenomsTest.length]+' '+famillesTest[Math.floor(a/prenomsTest.length)%famillesTest.length];
}
function urlPaiement(d,solde){
 return '/recette-stripe/paiement/?dossier='+encodeURIComponent(d.id)+(solde?'&type=solde':'');
}
function partagePaiement(d){
 const solde=d.initialPaye>0;
 const montant=solde?d.solde:d.versement;
 const bloc=elt('section','','panel partage-paiement');
 const copie=elt('button',solde?'Copier le lien du solde':'Copier le lien de paiement');
 const retour=elt('p','','note'); retour.setAttribute('role','status');
 const url=new URL(urlPaiement(d,solde),origineClient).href;
 const champ=elt('input'); champ.setAttribute('type','url');champ.readOnly=true;champ.value=url;
 champ.setAttribute('aria-label','Lien de paiement à partager');champ.hidden=true;
 bloc.append(elt('h2','Lien de paiement'),elt('p',(solde?'Solde : ':'À régler : ')+eur(montant)+(solde&&d.echeance?' · Échéance le '+df(d.echeance):'')),copie,champ,retour,elt('p','Lien de test uniquement. Rien n’est envoyé automatiquement depuis ce bouton.','note'));
 copie.addEventListener('click',async()=>{
  try{await navigator.clipboard.writeText(url);retour.textContent='Lien copié. Tu peux le coller dans ton message.';}
  catch{champ.hidden=false;champ.focus();champ.select();retour.textContent='Copie le lien affiché.';}
 });
 return bloc;
}

function remboursementDemo(d){
 const bloc=elt('section','','panel remboursement-demo');
 bloc.append(elt('h2','Remboursement'),elt('p','Vérification du paiement dans Stripe Sandbox…','note'));
 void proposerGestionStripe(d,bloc);
 return bloc;
}
async function proposerGestionStripe(d,bloc){
 const route='remboursements?dossier='+encodeURIComponent(d.id);
 try{
  const {paiements}=await charger(route);
  function dessiner(lignes,message=''){
   const statut=elt('p',message,'note');statut.setAttribute('role','status');
   bloc.replaceChildren(elt('h2','Remboursement Stripe'),elt('p','Mode test. Cette action ne débite rien et ne change pas la réservation.','note'),statut);
   const date=elt('input');date.type='date';date.value=dateParisRecette(new Date());
   const reloue=elt('input');reloue.type='checkbox';
   const calcul=()=>estimerRemboursementRecette(d,date.value,reloue.checked);
   if(calcul()){
    const zone=elt('div','','note'),ld=elt('label','Date de l’annulation '),lr=elt('label','Hébergement reloué aux mêmes dates ');
    ld.append(date);lr.append(reloue);
    const resultat=elt('p');resultat.setAttribute('role','status');
    const maj=()=>{const r=calcul();resultat.textContent=!r?'Indiquez la date réelle de l’annulation.':r.montant===null?'Aucun acompte distinct : montant à vérifier manuellement.':'Remboursement total selon le barème, avant déduction des remboursements déjà effectués : '+eur(r.montant)+'.';};
    date.addEventListener('change',maj);reloue.addEventListener('change',maj);maj();
    zone.append(ld,lr,resultat,elt('p','Estimation uniquement. Aucun remboursement automatique.'));
    bloc.append(zone);
   }
   for(const p of lignes){
    const sec=elt('section','','form-remboursement'), infos=elt('dl');
    dt(infos,'Encaissé',eur(p.encaisse));dt(infos,'Disponible à rembourser',eur(p.max));
    dt(infos,'Déjà remboursé',eur(p.historique.filter(r=>r.statut==='succeeded').reduce((s,r)=>s+r.montant,0)));
    sec.append(elt('h3',p.titre),infos);
    if(p.historique.length){
     const historique=elt('ul','','historique-remboursements');
     const lib={succeeded:'Confirmé',pending:'En cours',requires_action:'Action requise',failed:'Échec',canceled:'Annulé'};
     for(const r of p.historique)historique.append(elt('li',eur(r.montant)+' · '+(lib[r.statut]||r.statut)));
     sec.append(historique);
    }
    if(!p.max){bloc.append(sec);continue;}
    const form=elt('form'), id='remboursement-'+p.phase;
    const label=elt('label','Montant à rembourser (€)');label.htmlFor=id;
    const input=elt('input');input.id=id;input.inputMode='decimal';input.maxLength=12;
    input.placeholder='0,00';
    const voir=elt('button','Rembourser');voir.type='submit';
    const champs=elt('div'), review=elt('div','','actions-remboursement');
    champs.append(label,input,voir);form.append(champs,review);sec.append(form);bloc.append(sec);
    form.addEventListener('submit',e=>{
     e.preventDefault();review.replaceChildren();statut.textContent='';
     const montant=input.value.trim().replace(',','.');
     const cents=/^\d+(?:\.\d{1,2})?$/.test(montant)?Math.round(Number(montant)*100):0;
     if(!Number.isSafeInteger(cents)||cents<1||cents>p.max){statut.textContent='Saisis un montant entre 0,01 € et '+eur(p.max)+'.';input.focus();return;}
     const confirmer=elt('button','Confirmer '+eur(cents)+' dans Stripe test');confirmer.type='button';
     const annuler=elt('button','Modifier le montant');annuler.type='button';
     champs.hidden=true;
     annuler.addEventListener('click',()=>{review.replaceChildren();champs.hidden=false;input.focus();input.select();});
     review.append(elt('p','Stripe renverra '+eur(cents)+' sur le moyen de paiement utilisé. Le séjour restera réservé.'),confirmer,annuler);
     confirmer.focus();
     confirmer.addEventListener('click',async()=>{
      bloc.querySelectorAll('button,input').forEach(x=>x.disabled=true);
      const action=crypto.randomUUID();
      try{
       const r=await charger(route,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({action,confirme:true,cents,phase:p.phase})});
       const message=r.remboursement.statut==='succeeded'?'Stripe a confirmé le remboursement de '+eur(cents)+'.':'Stripe n’a pas confirmé le remboursement. Consulte son statut dans l’historique.';
       dessiner((await charger(route)).paiements,message);
      }catch{statut.textContent='Résultat non confirmé. Vérifie l’historique et Stripe avant tout nouvel essai.'; const relire=elt('button','Relire l’historique');relire.addEventListener('click',async()=>{try{dessiner((await charger(route)).paiements);}catch{statut.textContent='Impossible de relire Stripe pour l’instant.';}});bloc.append(relire);}
     },{once:true});
    });
   }
  }
  dessiner(paiements);
 }catch(e){bloc.replaceChildren(elt('h2','Remboursement'),elt('p',e.message||'Le remboursement Stripe est indisponible pour le moment.','note'));}
}

function statutDossier(d){return d.paye===0?'Paiement en attente':d.solde===0?'Réglé intégralement':'Acompte encaissé'}
function coordonneesDeTest(d){
 const bloc=elt('section','','panel coordonnees-test'), infos=elt('dl');
 bloc.style.overflowWrap='anywhere';
 dt(infos,'Prénom et nom',nomDossier(d));
 dt(infos,'E-mail',d.contactTest?.email??'Non renseigné');
 dt(infos,'Téléphone',d.contactTest?.telephone??'Non renseigné');
 dt(infos,'Commentaire',d.contactTest?.message??'Non renseigné');
 bloc.append(elt('h2','Coordonnées et commentaire'),elt('p','Données fictives saisies pour ce dossier, visibles dans la démo publique.','note'),infos);
 return bloc;
}
function notificationsDossier(d) {
 const messages=d.notifications??[];
 const section=elt('section','','panel notifications-demo');
 section.append(elt('h2','E-mails de réservation'),elt('p','En mode test, la confirmation est prévue après validation du paiement et le rappel du solde à J−30. Un aperçu ne prouve pas qu’un e-mail a été envoyé.','note'));
 const infos=elt('dl');
 const suivi=messages.find(m=>m.type==='solde');
 const aujourdHui=dateParisRecette(new Date());
 if(d.paye>0&&d.solde===0)dt(infos,'Rappel du solde','Aucun : séjour réglé intégralement');
 else if(d.paye===0)dt(infos,'Rappel du solde','En attente du premier paiement');
 else if(d.echeance){
  dt(infos,'Date prévue du rappel (J−30)',df(d.echeance));
  const etat=suivi?.envoiBoite==='accepte'?'Accepté par Resend (recette)'
   :suivi?.envoiBoite==='en_cours'?'Envoi en cours (recette)'
   :suivi?.envoiBoite==='non_confirme'?'Envoi non confirmé (recette)'
   :d.echeance>aujourdHui?'Planifié dans le parcours de test'
   :d.echeance===aujourdHui?'Échéance aujourd’hui · envoi non confirmé'
   :'Échéance passée · envoi non confirmé';
  dt(infos,'Statut du rappel',etat);
 }
 if(infos.childElementCount) section.append(infos);
 if(!messages.length) section.append(elt('p','Les aperçus apparaissent après confirmation du paiement d’un séjour renseigné.','note'));
 for(const m of messages){
  const fiche=elt('details');
  const texte=elt('p',m.texte);texte.style.whiteSpace='pre-line';texte.style.overflowWrap='anywhere';
  fiche.append(elt('summary',m.libelle+' · '+m.statut),...(m.envoi?[elt('p',m.envoi==='accepte'?'Simulation : envoi accepté par Resend.':m.envoi==='en_cours'?'Envoi en cours':'Envoi non confirmé','note')]:[]),...(m.envoiBoite?[elt('p',m.envoiBoite==='accepte'?'Boîte réelle : envoi accepté par Resend.':m.envoiBoite==='en_cours'?'Boîte réelle : envoi en cours.':'Boîte réelle : envoi non confirmé.','note')]:[]),elt('p','De : '+m.expediteur,'note'),...(m.repondreA?[elt('p','Répondre à : '+m.repondreA,'note')]:[]),elt('p','Objet : '+m.sujet),texte,a(m.lien,m.action));
  section.append(fiche);
 }
 return section;
}
function detailsDossier(d){
 const row=recap(d,true), fiche=elt('div','','fiche-dossier');
 const choix=elt('section','','panel');
 choix.append(elt('h2','Composition du séjour'));
 if(!d.details)choix.append(elt('p','Les hébergements, repas et options de ce test n’ont pas été enregistrés. Ils apparaîtront pour les nouvelles réservations.'));
 else{
  const c=d.details, synthese=elt('dl');
  dt(synthese,'Voyageurs',c.adultes+' adulte'+(c.adultes===1?'':'s')+(c.enfants?' et '+c.enfants+' enfant'+(c.enfants===1?'':'s'):''));
  const hebergements=[...c.chambres.map(k=>nomChambre[k]||'Chambre'),...(c.lits?[c.lits+' lit'+(c.lits===1?'':'s')+' en dortoir']:[])];
  dt(synthese,'Hébergement',hebergements.join(', '));
  dt(synthese,'Chevaux',String(c.chevaux));
  choix.append(synthese);
 }
 fiche.append(row,choix,coordonneesDeTest(d));
 if(d.details?.lignes.length){
  const prix=elt('section','','panel'), lignes=elt('dl');
  prix.append(elt('h2','Détail du devis'));
  for(const l of d.details.lignes){
   const libelle=(nomChambre[l.unite]||postes[l.id]||'Option du séjour')+(l.quantite>1?' × '+l.quantite:'');
   const dates=l.repas?.length?' · '+l.repas.map(r=>df(r.date)+' ('+r.personnes+' pers.)').join(', '):l.date?' · '+df(l.date):'';
   dt(lignes,libelle+dates,l.montant===null?'À confirmer':l.montant===0?'Compris':eur(l.montant));
  }
  prix.append(lignes);fiche.append(prix);
 }
 fiche.append(notificationsDossier(d));
 if(d.solde>0)fiche.append(partagePaiement(d));
 if(d.paye)fiche.append(remboursementDemo(d),a(origineClient+'/recette-stripe/confirmation/?dossier='+d.id,'Voir la confirmation côté client'));
 return fiche;
}
function recap(d,dashboard){
 const recap=elt('section','','panel recap'), infos=elt('dl');
 dt(infos,'Séjour',df(d.arrivee)+' → '+df(d.depart));
 dt(infos,'Total',eur(d.total)); dt(infos,dashboard?'Encaissé dans Stripe Sandbox':tr('À régler maintenant',"Due now"),eur(dashboard?d.paye:d.versement));
 if(dashboard){
  if(id)dt(infos,'Statut du paiement',statutDossier(d));
  if(!d.paye)dt(infos,d.versement<d.total?'Acompte à régler':'Paiement intégral à régler',eur(d.versement));
  else if(d.solde>0){
   dt(infos,'Solde restant',eur(d.solde));
   if(d.echeance)dt(infos,'Échéance du solde (J−30)',df(d.echeance));
  }
 }else dt(infos,tr('Solde restant',"Balance remaining"),eur(d.total-d.versement));
 recap.append(elt('h2',dashboard?nomDossier(d):tr('Dossier ','Booking ')+d.id.slice(0,8).toUpperCase()));
 if(dashboard)recap.append(elt('p',(nomPublic(d)?'Nom saisi pour le test':'Nom fictif attribué')+' · Réf. '+d.id.slice(0,8).toUpperCase(),'note dossier-reference'));
 recap.append(infos);
 return recap;
}

const vitrine='https://vitrine-balades-et-sejours.chambalade-vitrine.pages.dev/';
function confirmation(d){
 if(!d.paye){
  p.append(elt('h1',tr('Paiement non confirmé',"Payment not confirmed")),
    elt('p',tr('Nous n’avons pas reçu de confirmation de Stripe pour ce dossier. Aucun paiement n’est indiqué comme encaissé.',"We have not received confirmation from Stripe for this booking. No payment is recorded."),'lead'),
    a('/recette-stripe/paiement/?dossier='+d.id,tr('Revenir au paiement',"Back to payment")));
  return;
 }
 document.title=tr('Séjour confirmé · Chambalade',"Stay confirmed | Chambalade");
 p.classList.add('confirmation');
 const intro=elt('section','','confirmation-intro');
 const pastille=elt('span','✓','confirmation-coche');pastille.setAttribute('aria-hidden','true');
 intro.append(pastille,elt('p',tr('Paiement reçu',"Payment received"),'sur-titre'),elt('h1',tr('Votre séjour est confirmé',"Your stay is confirmed")),
  elt('p',tr('Merci d’avoir choisi Chambalade. Voici le récapitulatif de votre réservation.',"Thank you for choosing Chambalade. Here are the details of your booking."),'lead'),
  elt('p',tr('Référence · ',"Reference · ")+d.id.slice(0,8).toUpperCase(),'reference'));
 const grille=elt('div','','layout');
 const dates=elt('section','','panel');
 const nuits=Math.round((Date.parse(d.depart)-Date.parse(d.arrivee))/86400000);
 const calendrier=elt('dl');
 dt(calendrier,tr('Arrivée',"Check-in"),df(d.arrivee));
 dt(calendrier,tr('Départ',"Check-out"),df(d.depart));
 dt(calendrier,tr('Durée',"Length of stay"),nuits+' '+(nuits===1?tr('nuit',"night"):tr('nuits',"nights")));
 dates.append(elt('h2',tr('Votre séjour',"Your stay")),calendrier);
 const paiement=elt('section','','panel recap'), lignes=elt('dl');
 dt(lignes,tr('Total du séjour',"Total for your stay"),eur(d.total));dt(lignes,d.solde?tr('Acompte payé',"Deposit paid"):tr('Montant payé',"Amount paid"),eur(d.paye));
 dt(lignes,d.solde?tr('Solde à régler',"Balance due"):tr('Reste à payer',"Amount outstanding"),eur(d.solde));
 paiement.append(elt('h2',tr('Votre paiement',"Your payment")),lignes);
 if(d.solde&&d.echeance) paiement.append(elt('p',tr('Solde prévu le ',"Balance due on ")+df(d.echeance)+tr('. Le solde se règle en ligne, sans prélèvement automatique.',". Pay online using the link in your email. Nothing will be charged automatically."),'note'));
 if(!d.solde) paiement.append(elt('p',tr('Tout est réglé. Aucun autre paiement à prévoir.',"You have paid in full. There is nothing else to pay."),'note'));
 grille.append(dates,paiement);
 const suite=elt('section','','confirmation-suite');
 suite.append(elt('h2',tr('Une question avant votre séjour ?',"Questions before your stay?")),
  elt('p',tr('Gardez votre référence pour tout échange avec Chambalade.',"Keep your booking reference handy when you contact us.")));
 const liens=elt('div','','confirmation-liens');
 const accueil=a(vitrine+(anglais?'en/':''),tr('Retour à l’accueil',"Back to the homepage"));accueil.className='bouton-lien';
 liens.append(accueil,a(vitrine+(anglais?'en/':'')+'#contacts',tr('Contacter Chambalade',"Contact Chambalade")));
 suite.append(liens);
 if(d.confirmationARenvoyer){
  const conteneur=elt('div','','confirmation-email');
  const btn=elt('button',tr('Recevoir la confirmation par e-mail',"Email me the booking confirmation"));
  btn.type='button';
  const etat=elt('p','','note');etat.setAttribute('role','status');
  btn.addEventListener('click',async()=>{
   btn.disabled=true;
   try {
    await charger('confirmation-email?dossier='+encodeURIComponent(d.id),{method:'POST'});
    etat.textContent=tr('Confirmation envoyée.',"Confirmation sent.");
    btn.hidden=true;
   } catch(e) {etat.textContent=e.message;btn.disabled=false;}
  });
  conteneur.append(btn,etat);suite.append(conteneur);
 }
 p.append(intro,grille,suite);
}


const TABLEAU='/recette-stripe/tableau/';
const joursAdecouper=(iso,n)=>{const d=new Date(iso+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const libelleJour=new Intl.DateTimeFormat('fr-FR',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'});
const cleJour=iso=>libelleJour.format(new Date(iso+'T12:00:00Z'));
function tableauNav(vue,du=''){
 const e=elt('nav','','tableau-nav');e.setAttribute('aria-label','Vues du tableau de bord');
 for(const [k,t] of [['reservations','Réservations'],['planning','Planning'],['repas','Repas']]){
  const l=a(k==='reservations'?TABLEAU:TABLEAU+'?vue='+k+(du?'&du='+encodeURIComponent(du):''),t);
  if(k===vue)l.setAttribute('aria-current','page');
  e.append(l);
 }
 return e;
}
const versSemaine=(vue,du)=>TABLEAU+'?vue='+vue+'&du='+encodeURIComponent(du);
const menus=[['petit_dejeuner','Petit-déjeuner'],['dejeuner','Déjeuner sur place'],['pique_nique','Pique-nique à emporter'],['diner','Dîner']];
function nomHébergement(d){
 if(!d.details)return 'Hébergement non enregistré';
 return [...d.details.chambres.map(k=>nomChambre[k]||'Chambre'),
  ...(d.details.lits?[d.details.lits+' lit'+(d.details.lits===1?'':'s')+' en dortoir']:[])].join(' · ')||'Hébergement non enregistré';
}
function lienDossier(d){return a(TABLEAU+'?dossier='+d.id,nomDossier(d)+' · '+d.id.slice(0,8).toUpperCase());}
function clefsHébergement(d){return d.details?[...d.details.chambres,...(d.details.lits?['dortoir']:[])]:[];}
function jourMénages(date,dossiers){
 const filtres=[['Départs · à nettoyer',dossiers.filter(d=>d.depart===date)],['Arrivées · à préparer',dossiers.filter(d=>d.arrivee===date)]];
 const card=elt('article','','panel jour-organisation');
 card.append(elt('h2',cleJour(date)));
 const departants=new Set(filtres[0][1].flatMap(clefsHébergement));
 const rotations=[...new Set(filtres[1][1].flatMap(clefsHébergement).filter(k=>departants.has(k)))];
 if(rotations.length)card.append(elt('p','Rotation le même jour : '+rotations.map(k=>k==='dortoir'?'dortoir (vérifier les lits)':nomChambre[k]||'chambre').join(', ')+'.','mode'));
 if(filtres.every(([,liste])=>!liste.length)) card.append(elt('p','Aucune arrivée ni aucun départ.','note'));
 for(const [titre,liste] of filtres){
  if(!liste.length)continue;
  const ul=elt('ul','','jour-liste');
  card.append(elt('h3',titre+' ('+liste.length+')'),ul);
  for(const d of liste){const li=elt('li');li.append(lienDossier(d),elt('span',nomHébergement(d),'note'));ul.append(li);}
 }
 return card;
}
function jourRepas(date,dossiers){
 const card=elt('article','','panel jour-organisation');card.append(elt('h2',cleJour(date)));
 const concernee=dossiers.filter(d=>d.arrivee<=date&&date<=d.depart);
 const nonRenseignes=concernee.filter(d=>!d.details);
 const compte=elt('dl');
 for(const [key,label] of menus){
  let nb=0;
  for(const d of concernee){
   if(!d.details)continue;
   if(key==='petit_dejeuner'){
    if(d.arrivee<date&&date<=d.depart)nb+=d.details.adultes+d.details.enfants;
    continue;
   }
   for(const l of d.details.lignes){
    if(l.id!==key)continue;
    for(const r of l.repas??[])if(r.date===date)nb+=r.personnes;
   }
  }
  dt(compte,label,nb+' '+(key==='petit_dejeuner'?'pers.':nb===1?'portion':'portions'));
 }
 card.append(compte);
 if(nonRenseignes.length)card.append(elt('p',nonRenseignes.length+' '+(nonRenseignes.length===1?'dossier ancien sans détail repas':'dossiers anciens sans détail repas')+' : quantités non comptées.','note'));
 return card;
}
async function afficherPlanning(vue,du){
 const data=await charger('planning'+(du?'?du='+encodeURIComponent(du):''));
 const menages=vue==='planning';
 document.title=(menages?'Planning des séjours':'Repas à préparer')+' · Chambalade';
 p.append(tableauNav(vue,data.du),elt('h1',menages?'Planning des séjours':'Repas à préparer'),
  elt('p',menages?'Les arrivées et les départs des réservations confirmées, jour par jour.':'Les quantités par jour pour les séjours confirmés. Le petit-déjeuner est compté les matins suivant chaque nuit.','lead'));
 const plage=elt('div','','plan-plage'), calendrier=elt('input');
 calendrier.type='date';calendrier.id='plan-date';calendrier.value=data.du;
 const label=elt('label','Choisir une date');label.htmlFor=calendrier.id;
 calendrier.addEventListener('change',()=>{if(calendrier.value)location.assign(versSemaine(vue,calendrier.value));});
 plage.append(a(versSemaine(vue,joursAdecouper(data.du,-7)),'← Semaine précédente'),a(versSemaine(vue,data.aujourdhui),'Aujourd’hui'),a(versSemaine(vue,joursAdecouper(data.du,7)),'Semaine suivante →'),label,calendrier);
 p.append(elt('p','Semaine du '+df(data.du)+' au '+df(data.au),'plan-semaine'),plage);
 if(data.tronque)p.append(elt('p','Plus de 100 réservations pour cette semaine : les résultats affichés ne sont pas exhaustifs.','note'));
 const jours=elt('div','','agenda-semaine');
 for(let i=0;i<7;i++){
  const date=joursAdecouper(data.du,i);
  jours.append(menages?jourMénages(date,data.dossiers):jourRepas(date,data.dossiers));
 }
 p.append(jours);
}

async function afficher(){
 if(location.pathname.endsWith('/confirmation/')){
  const d=await charger('dossier?dossier='+encodeURIComponent(id));chargerLangue(d);confirmation(d);
  return;
 }

 if(location.pathname.endsWith('/tableau/')){
  const q=new URLSearchParams(location.search), vue=q.get('vue');
  if(!id&&(vue==='planning'||vue==='repas')){await afficherPlanning(vue,q.get('du'));return;}

  if(id){
   const d=await charger('dossier?dossier='+encodeURIComponent(id));
   p.append(a('/recette-stripe/tableau/','← Tous les dossiers'),elt('h1','Détail de la réservation'),detailsDossier(d));
  }else{

   document.title='Gestion des réservations · Chambalade';
   p.append(tableauNav('reservations'),elt('h1','Réservations et paiements'),elt('p','Suivez les réservations Chambalade, les acomptes et les soldes au même endroit.','lead'));
   const r=await charger('dossiers'), dossiers=r.dossiers;
   const confirmes=dossiers.filter(d=>d.paye>0);
   const stats=elt('div','','dashboard-stats');
   for(const [label,val] of [
    ['Réservations confirmées',String(confirmes.length)],
    ['Encaissé en test',eur(confirmes.reduce((sum,d)=>sum+d.paye,0))],
    ['Soldes des réservations confirmées',eur(confirmes.reduce((sum,d)=>sum+d.solde,0))],
   ]){
    const c=elt('div','','panel dashboard-total');
    c.append(elt('span',label),elt('strong',val));stats.append(c);
   }
   const controle=elt('div','','dashboard-filtres'), choix=elt('select','','dashboard-select');
   choix.id='filtre-dossiers';
   const label=elt('label','Afficher les dossiers');label.htmlFor=choix.id;
   for(const [value,name] of [['tous','Tous'],['confirmes','Réservations confirmées'],['en-attente','Paiement initial en attente'],['solde','Solde restant après acompte']]){
    const option=elt('option',name);option.value=value;choix.append(option);
   }
   controle.append(label,choix);
   const grille=elt('div','','liste-dossiers');
   function dessiner(){
    grille.replaceChildren();
    const selection=dossiers.filter(d=>choix.value==='tous'||choix.value==='confirmes'&&d.paye>0||choix.value==='en-attente'&&!d.paye||choix.value==='solde'&&d.paye>0&&d.solde>0);
    for(const d of selection){
     const carte=recap(d,true), ref=d.id.slice(0,8).toUpperCase();
     const lien=a('/recette-stripe/tableau/?dossier='+d.id,'Ouvrir la réservation');
     lien.setAttribute('aria-label','Voir le détail du dossier '+ref);
     lien.className='bouton-lien';
     carte.prepend(elt('p',statutDossier(d),'mode dossier-statut'));
     carte.append(lien);grille.append(carte);
    }
    if(!selection.length)grille.append(elt('p','Aucun dossier dans cette catégorie.'));
   }
   choix.addEventListener('change',dessiner);
   dessiner();
   p.append(stats,controle,grille);
   if(dossiers.length===50)p.append(elt('p','Les indicateurs portent sur les 50 derniers dossiers de test.','note'));
  }
 } else {
  const d=await charger('dossier?dossier='+encodeURIComponent(id));
  chargerLangue(d);
  document.title=tr('Chambalade · Paiement','Payment | Chambalade');
  const solde=new URL(location.href).searchParams.get('type')==='solde';
  if(solde&&!d.initialPaye){location.replace(urlPaiement(d,false));return;}
  if(solde?d.solde===0:d.initialPaye>0){location.replace('/recette-stripe/confirmation/?dossier='+d.id+suffixeLangue());return;}
  p.append(elt('h1',solde?tr('Régler votre solde',"Pay your balance"):d.versement===d.total?tr('Régler votre séjour',"Pay for your stay"):tr('Régler votre acompte',"Pay your deposit")));
  if(new URL(location.href).searchParams.has('annule'))p.append(elt('p',tr('Le paiement a été interrompu. Vous pouvez réessayer depuis cette page.',"Payment was interrupted. You can try again from this page."),'lead'));
  const grille=elt('div','','layout'), actions=elt('section','','panel pay'), btn=elt('button',tr('Payer ',"Pay ")+eur(solde?d.solde:d.versement));
  actions.append(elt('h2',tr('Paiement sécurisé',"Secure payment")));
  if(solde?d.solde>0:!d.initialPaye){
   actions.append(elt('p',tr('Le formulaire Stripe propose la carte bancaire, et Apple Pay ou Google Pay sur les appareils compatibles.',"Pay by card, or use Apple Pay or Google Pay on compatible devices.")),btn);
   btn.addEventListener('click',async()=>{btn.disabled=true;try{
    const r=await charger('demarrer?dossier='+encodeURIComponent(id)+(solde?'&type=solde':''),{method:'POST'});
    location.assign(r.checkout);
   }catch(e){actions.append(elt('p',e.message));btn.disabled=false}});
  }
  const rappel=elt('section','','panel regles-paiement');
  const regles=reglesRecette[tr('fr','en')];
  if(d.versionPolitique===versionPolitique)for(const [titre,lignes] of [[tr('Règles de paiement','Payment terms'),regles.paiement],[tr('Conditions d’annulation','Cancellation terms'),regles.annulation]]){
   const liste=elt('ul');
   liste.append(...lignes.map(texte=>elt('li',texte)));
   rappel.append(elt('h2',titre),liste);
  }
  if(d.versionPolitique!==versionPolitique)rappel.append(elt('p',tr('Ce dossier conserve les conditions de paiement applicables à sa création.', 'This booking keeps the payment terms in force when it was created.')));
  if(solde){
   const rec=elt('section','','panel recap'), infos=elt('dl');
   dt(infos,tr('Total du séjour',"Total for your stay"),eur(d.total));dt(infos,tr('Déjà réglé',"Already paid"),eur(d.paye));dt(infos,tr('Solde à régler',"Balance due"),eur(d.solde));dt(infos,tr('Échéance',"Due date"),df(d.echeance));
   rec.append(elt('h2',tr('Votre paiement',"Your payment")),infos);grille.append(actions,rec);
  }else grille.append(actions,recap(d,false));
  p.append(grille,rappel);
 }
 p.append(a(origineClient+tr('/recette-stripe/','/recette-stripe/?lang=en'),tr('Revenir à la réservation',"Back to booking")));
}
afficher().catch(e=>p.append(elt('p',e.message)));

