
'use strict';
const p=document.querySelector('#stripe-recette');
const prefix='/recette-stripe/api/';
const origineClient='https://chambalade-reservation-demo.pages.dev';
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
const nomChambre={chambre_privee:'Chambre 3',chambre_2:'Chambre 2',chambre_3:'Chambre 1'};
const postes={
 dortoir:'Lit en dortoir',draps_dortoir:'Linge de lit',chambre_privee:'Chambre avec salle de bain privée',chambre_partagee:'Chambre avec sanitaires partagés',
 petit_dejeuner:'Petit-déjeuner',pique_nique:'Pique-nique',dejeuner:'Déjeuner sur place',diner:'Dîner',
 cheval:'Paddock et foin',chiens:'Chien en chambre',serviettes:'Serviette de bain',aliment_cheval:'Aliment pour cheval',
 taxe_sejour:'Taxe de séjour',courses_roybon:'Livraison depuis Roybon',courses_intermarche:'Livraison de courses',bagages:'Transfert de bagages',
 carriere:'Location de la carrière',ptv:'Location du PTV',forfait_resident:'Forfait carrière et PTV',
 initiation_carriere:'Initiation en carrière',initiation_balade:'Initiation en balade',balade:'Balade encadrée',rando_journee:'Randonnée à cheval',
 trottinette_1h:'Trottinette électrique · 1 h',trottinette_2h:'Trottinette électrique · 2 h',trec_journee:'Journée TREC',trec_weekend:'Week-end TREC',
};

const prenomsTest=['Camille','Sacha','Lou','Noa','Charlie','Alix','Robin','Sam','Dorian','Nora','Ariel','Morgan'];
const famillesTest=['Exemple','Démo','Échantillon','Fictif'];
function nomDossier(d){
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
 const key='chambalade-remboursement-demo-v1:'+d.id;
 const historique=()=>{try{
  const v=JSON.parse(localStorage.getItem(key)??'[]');
  return Array.isArray(v)?v.filter(x=>Number.isSafeInteger(x?.cents)&&x.cents>0&&typeof x.date==='string'&&Number.isFinite(Date.parse(x.date))):[];
 }catch{return [];}};
 const total=h=>Math.min(d.paye,h.reduce((sum,x)=>sum+x.cents,0));
 function rendre(message=''){
  const h=historique(), rembourse=total(h), maxi=d.paye-rembourse;
  const titre=elt('h2','Remboursement');
  const statut=elt('p',message);statut.setAttribute('role','status');statut.tabIndex=-1;
  const chiffres=elt('dl');
  dt(chiffres,'Encaissé en test',eur(d.paye));
  dt(chiffres,'Remboursé (simulation)',eur(rembourse));
  dt(chiffres,'Net après simulation',eur(maxi));
  bloc.replaceChildren(titre,elt('p','Simulation enregistrée sur ce navigateur. Aucun remboursement n’est envoyé à Stripe et la réservation ne change pas.','note'),chiffres,statut);
  if(h.length){
   const liste=elt('ul','','historique-remboursements');
   for(const x of h)liste.append(elt('li',eur(x.cents)+' · '+new Intl.DateTimeFormat('fr-FR',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Paris'}).format(new Date(x.date))));
   bloc.append(elt('h3','Historique de la simulation'),liste);
  }
  if(message)statut.focus();
  if(!maxi){bloc.append(elt('p','Tout le montant encaissé a été remboursé dans la simulation.','note'));return;}
  const form=elt('form','','form-remboursement');
  const type=elt('select');type.id='type-remboursement';
  for(const [val,txt] of [['total','Tout le montant disponible'],['partiel','Un montant partiel']]){const opt=elt('option',txt);opt.value=val;type.append(opt);}
  const l1=elt('label','Type de remboursement');l1.htmlFor=type.id;
  const zone=elt('div');zone.hidden=true;
  const input=elt('input');input.id='montant-remboursement';input.inputMode='decimal';input.maxLength=12;
  const l2=elt('label','Montant en euros');l2.htmlFor=input.id;
  zone.append(l2,input);
  const review=elt('button','Vérifier le montant');review.type='submit';
  const actions=elt('div','','actions-remboursement');
  form.append(l1,type,zone,review,actions);bloc.append(form);
  function effacer(){actions.replaceChildren();statut.textContent='';}
  type.addEventListener('change',()=>{zone.hidden=type.value!=='partiel';input.required=!zone.hidden;effacer();});
  input.addEventListener('input',effacer);
  form.addEventListener('submit',e=>{
   e.preventDefault();effacer();
   const v=input.value.trim().replace(',','.');
   const cents=type.value==='total'?maxi:/^\d+(?:\.\d{1,2})?$/.test(v)?Math.round(Number(v)*100):0;
   if(!Number.isSafeInteger(cents)||cents<1||cents>maxi){statut.textContent='Saisis un montant entre 0,01 € et '+eur(maxi)+'.';statut.focus();return;}
   const annuler=elt('button','Annuler');annuler.type='button';
   const confirmer=elt('button','Confirmer '+eur(cents)+' (test)');confirmer.type='button';
   actions.append(elt('p','Montant à rembourser : '+eur(cents)),confirmer,annuler);
   confirmer.focus();
   annuler.addEventListener('click',()=>{effacer();review.focus();});
   confirmer.addEventListener('click',()=>{
    confirmer.disabled=true;
    const actuel=historique();
    if(total(actuel)!==rembourse){rendre('Le montant disponible a changé. Vérifie le nouvel historique.');return;}
    try{localStorage.setItem(key,JSON.stringify([{cents,date:new Date().toISOString()},...actuel]));}
    catch{statut.textContent='La simulation n’a pas pu être enregistrée dans ce navigateur.';statut.focus();confirmer.disabled=false;return;}
    rendre('Remboursement simulé : '+eur(cents)+'.');
   },{once:true});
  });
 }
 rendre();void proposerGestionStripe(d,bloc);return bloc;
}


async function proposerGestionStripe(d,bloc){
 const route='remboursements?dossier='+encodeURIComponent(d.id);
 try{
  const {paiements}=await charger(route);
  function dessiner(lignes,message=''){
   const statut=elt('p',message,'note');statut.setAttribute('role','status');
   bloc.replaceChildren(elt('h2','Remboursement Stripe'),elt('p','Mode test. Cette action ne débite rien et ne change pas la réservation.','note'),statut);
   for(const p of lignes){
    const sec=elt('section','','form-remboursement'), infos=elt('dl');
    dt(infos,'Encaissé',eur(p.encaisse));dt(infos,'Disponible à rembourser',eur(p.max));
    sec.append(elt('h3',p.titre),infos);
    if(p.historique.length){
     const historique=elt('ul','','historique-remboursements');
     const lib={succeeded:'Confirmé',pending:'En cours',requires_action:'Action requise',failed:'Échec',canceled:'Annulé'};
     for(const r of p.historique)historique.append(elt('li',eur(r.montant)+' · '+(lib[r.statut]||r.statut)));
     sec.append(historique);
    }
    if(!p.max){bloc.append(sec);continue;}
    const form=elt('form'), id='remboursement-'+p.phase;
    const label=elt('label','Montant en euros');label.htmlFor=id;
    const input=elt('input');input.id=id;input.inputMode='decimal';input.maxLength=12;
    const plein=elt('button','Tout rembourser');plein.type='button';
    const voir=elt('button','Vérifier le montant');voir.type='submit';
    const boutons=elt('div','','actions-remboursement'), review=elt('div','','actions-remboursement');
    boutons.append(voir,plein);form.append(label,input,boutons,review);sec.append(form);bloc.append(sec);
    input.addEventListener('input',()=>review.replaceChildren());
    plein.addEventListener('click',()=>{input.value=(p.max/100).toFixed(2).replace('.',',');form.requestSubmit();});
    form.addEventListener('submit',e=>{
     e.preventDefault();review.replaceChildren();
     const montant=input.value.trim().replace(',','.');
     const cents=/^\d+(?:\.\d{1,2})?$/.test(montant)?Math.round(Number(montant)*100):0;
     if(!Number.isSafeInteger(cents)||cents<1||cents>p.max){statut.textContent='Saisis un montant jusqu’à '+eur(p.max)+'.';return;}
     const confirmer=elt('button','Confirmer '+eur(cents)+' dans Stripe test');confirmer.type='button';
     const annuler=elt('button','Annuler');annuler.type='button';
     annuler.addEventListener('click',()=>{review.replaceChildren();voir.focus();});
     review.append(elt('p','Rembourser '+eur(cents)+' sur ce paiement ?'),confirmer,annuler);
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
 }catch(e){if(e.message!=='Remboursement Stripe réservé à la gestion.')bloc.prepend(elt('p','Le remboursement Stripe est indisponible pour le moment.','note'));}
}

function statutDossier(d){return d.paye===0?'Paiement en attente':d.solde===0?'Réglé intégralement':'Acompte encaissé'}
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
 fiche.append(row,choix);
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
 if(d.solde>0)fiche.append(partagePaiement(d));
 if(d.paye)fiche.append(remboursementDemo(d),a(origineClient+'/recette-stripe/confirmation/?dossier='+d.id,'Voir la confirmation côté client'));
 return fiche;
}
function recap(d,dashboard){
 const recap=elt('section','','panel recap'), infos=elt('dl');
 dt(infos,'Séjour',df(d.arrivee)+' → '+df(d.depart));
 dt(infos,'Total',eur(d.total)); dt(infos,dashboard?'Encaissé dans Stripe Sandbox':'À régler maintenant',eur(dashboard?d.paye:d.versement));
 dt(infos,'Solde restant',eur(dashboard?d.solde:d.total-d.versement));
 if(dashboard && id){dt(infos,'Statut du paiement',statutDossier(d));if(d.solde && d.versement<d.total && d.echeance)dt(infos,'Date du solde',df(d.echeance));}
 recap.append(elt('h2',dashboard?nomDossier(d):'Dossier '+d.id.slice(0,8).toUpperCase()));
 if(dashboard)recap.append(elt('p','Nom fictif · Réf. '+d.id.slice(0,8).toUpperCase(),'note dossier-reference'));
 recap.append(infos);
 return recap;
}

const vitrine='https://vitrine-balades-et-sejours.chambalade-vitrine.pages.dev/';
function confirmation(d){
 if(!d.paye){
  p.append(elt('h1','Paiement non confirmé'),
    elt('p','Nous n’avons pas reçu de confirmation de Stripe pour ce dossier. Aucun paiement n’est indiqué comme encaissé.','lead'),
    a('/recette-stripe/paiement/?dossier='+d.id,'Revenir au paiement'));
  return;
 }
 document.title='Séjour confirmé · Chambalade';
 p.classList.add('confirmation');
 const intro=elt('section','','confirmation-intro');
 const pastille=elt('span','✓','confirmation-coche');pastille.setAttribute('aria-hidden','true');
 intro.append(pastille,elt('p','Paiement reçu','sur-titre'),elt('h1','Votre séjour est confirmé'),
  elt('p','Merci d’avoir choisi Chambalade. Voici le récapitulatif de votre réservation.','lead'),
  elt('p','Référence · '+d.id.slice(0,8).toUpperCase(),'reference'));
 const grille=elt('div','','layout');
 const dates=elt('section','','panel');
 const nuits=Math.round((Date.parse(d.depart)-Date.parse(d.arrivee))/86400000);
 const calendrier=elt('dl');
 dt(calendrier,'Arrivée',df(d.arrivee));
 dt(calendrier,'Départ',df(d.depart));
 dt(calendrier,'Durée',nuits+' '+(nuits===1?'nuit':'nuits'));
 dates.append(elt('h2','Votre séjour'),calendrier);
 const paiement=elt('section','','panel recap'), lignes=elt('dl');
 dt(lignes,'Total du séjour',eur(d.total));dt(lignes,d.solde?'Acompte payé':'Montant payé',eur(d.paye));
 dt(lignes,d.solde?'Solde à régler':'Reste à payer',eur(d.solde));
 paiement.append(elt('h2','Votre paiement'),lignes);
 if(d.solde&&d.echeance) paiement.append(elt('p','Solde prévu le '+df(d.echeance)+'. En conditions réelles, un lien de paiement vous sera envoyé 30 jours avant l’arrivée, sans prélèvement automatique.','note'));
 if(!d.solde) paiement.append(elt('p','Tout est réglé. Aucun autre paiement à prévoir.','note'));
 grille.append(dates,paiement);
 const suite=elt('section','','confirmation-suite');
 suite.append(elt('h2','Une question avant votre séjour ?'),
  elt('p','Gardez votre référence pour tout échange avec Chambalade.'));
 const liens=elt('div','','confirmation-liens');
 const accueil=a(vitrine,'Retour à l’accueil');accueil.className='bouton-lien';
 liens.append(accueil,a(vitrine+'#contacts','Contacter Chambalade'));
 suite.append(liens,elt('p','Aperçu de test : aucun séjour réel n’est réservé et aucun e-mail n’a été envoyé.','note'));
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
  confirmation(await charger('dossier?dossier='+encodeURIComponent(id)));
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
  const solde=new URL(location.href).searchParams.get('type')==='solde';
  if(solde&&!d.initialPaye){location.replace(urlPaiement(d,false));return;}
  if(solde?d.solde===0:d.initialPaye>0){location.replace('/recette-stripe/confirmation/?dossier='+d.id);return;}
  p.append(elt('h1',solde?'Régler votre solde':d.versement===d.total?'Régler votre séjour':'Régler votre acompte'));
  if(new URL(location.href).searchParams.has('annule'))p.append(elt('p','Le paiement a été interrompu. Vous pouvez réessayer depuis cette page.','lead'));
  const grille=elt('div','','layout'), actions=elt('section','','panel pay'), btn=elt('button','Continuer vers le paiement Stripe');
  actions.append(elt('h2','Paiement sécurisé de test'));
  if(solde?d.solde>0:!d.initialPaye){
   actions.append(elt('p','Le formulaire Stripe propose la carte bancaire, et Apple Pay ou Google Pay sur les appareils compatibles.'),btn,
    elt('p','Carte fictive : 4242 4242 4242 4242 · Date future · CVC 123','note'),
    elt('p','N’utilisez cette carte que si Stripe indique que vous êtes en mode test. Apple Pay et Google Pay utilisent le portefeuille de votre appareil.','note'));
   btn.addEventListener('click',async()=>{btn.disabled=true;try{
    const r=await charger('demarrer?dossier='+encodeURIComponent(id)+(solde?'&type=solde':''),{method:'POST'});
    location.assign(r.checkout);
   }catch(e){actions.append(elt('p',e.message));btn.disabled=false}});
  }
  const rappel=elt('section','','panel regles-paiement');
  const regles=elt('ul');
  regles.append(
    elt('li','Plus de 30 jours avant l’arrivée : acompte de 25 %. Un lien est envoyé 30 jours avant l’arrivée pour régler le solde, sans prélèvement automatique.'),
    elt('li','30 jours ou moins avant l’arrivée : paiement intégral à la réservation.'));
  rappel.append(elt('h2','Règles de paiement'),regles);
  if(solde){
   const rec=elt('section','','panel recap'), infos=elt('dl');
   dt(infos,'Total du séjour',eur(d.total));dt(infos,'Déjà réglé',eur(d.paye));dt(infos,'Solde à régler',eur(d.solde));dt(infos,'Échéance',df(d.echeance));
   rec.append(elt('h2','Votre paiement'),infos);grille.append(actions,rec);
  }else grille.append(actions,recap(d,false));
  p.append(grille,rappel);
 }
 p.append(a(origineClient+'/recette-stripe/','Revenir au formulaire de test'));
}
afficher().catch(e=>p.append(elt('p',e.message)));

