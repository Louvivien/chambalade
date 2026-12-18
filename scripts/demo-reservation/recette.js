'use strict';
const prefix='chambalade-recette-v1:';
const racine=document.querySelector('#recette');
const tableau=location.pathname.startsWith('/vue-gestion');
const euro=new Intl.NumberFormat('fr-FR',{style:'currency',currency:'EUR'});
const fmt=n=>euro.format(n/100);
const date=new Intl.DateTimeFormat('fr-FR',{dateStyle:'long',timeZone:'UTC'});
const jour=s=>date.format(new Date(s+'T12:00:00Z'));
function elt(tag,text,attrs={}){const e=document.createElement(tag);e.textContent=text;for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);return e}
function lien(text,href){return elt('a',text,{href})}
function ajouter(p,...es){p.append(...es);return p}
const id=new URL(location.href).searchParams.get('dossier');
const valable=id=>typeof id==='string'&&/^[a-f0-9-]{36}$/.test(id);
function lire(id){if(!valable(id))return null;try {const d=JSON.parse(sessionStorage.getItem(prefix+id));return d?.id===id?d:null}catch{return null}}
const titres={a_payer:'Paiement à simuler',paye:'Paiement fictif confirmé',refuse:'Paiement fictif refusé',annule:'Paiement annulé'};
function detail(label,value){return ajouter(elt('div',''),elt('dt',label),elt('dd',value))}
function recap(d,dashboard){
  const card=elt('section','',{class:'panel recap'});
  const liste=elt('dl','');
  liste.append(detail('Séjour',jour(d.arrivee)+' → '+jour(d.depart)),detail('Voyageurs',String(d.adultes+d.enfants)),detail('Chambres / lits / chevaux',d.chambres+' / '+d.lits+' / '+d.chevaux),detail('Total du séjour',fmt(d.total)));
  const due=detail(dashboard?'Encaissé en test':d.versement===d.total?'À régler maintenant':'Acompte à régler',fmt(dashboard?d.paye:d.versement));due.className='due';liste.append(due);
  if(dashboard) liste.append(detail('Restant sur le dossier',fmt(d.total-d.paye)));
  else liste.append(detail(d.versement===d.total?'Aucun autre paiement':'Solde à J−30 · '+jour(d.echeance),fmt(d.total-d.versement)));
  return ajouter(card,elt('h2','Récapitulatif'),liste);
}
function bouton(texte,etat,classe='primary'){
 const b=elt('button',texte,{type:'button',class:classe});
 b.addEventListener('click',()=>{const d=lire(id);if(!d||d.statut==='paye')return;d.statut=etat;d.paye=etat==='paye'?d.versement:0;sessionStorage.setItem(prefix+id,JSON.stringify(d));afficher();});
 return b;
}
function afficher(){
 const d=lire(id);
 racine.replaceChildren();
 if(tableau){
   document.title='Chambalade · Tableau de bord de test';
   racine.append(elt('h1','Tableau de bord de test'),elt('p','Les dossiers fictifs de cet onglet sont visibles ci-dessous. Rien n’est envoyé à Chambalade.',{class:'lead'}));
   const ids=id?[id]:Object.keys(sessionStorage).filter(k=>k.startsWith(prefix)).map(k=>k.slice(prefix.length));
   for(const k of ids.slice(-20).reverse()) {
      const row=lire(k);if(!row)continue;
      racine.append(elt('h2',titres[row.statut]+' · '+k.slice(0,8).toUpperCase()),recap(row,true));
   }
   if(!ids.some(lire))racine.append(elt('p','Aucun dossier de test dans cet onglet.'));
   racine.append(lien('Voir l’exemple de tableau de bord','/vue-gestion-exemple/'));
 }else if(d){
   racine.append(elt('h1',d.statut==='a_payer'?(d.total===d.versement?'Régler votre séjour':'Régler votre acompte'):titres[d.statut]));
   const actions=elt('section','',{class:'panel pay choices'});
   actions.append(elt('h2','Paiement de test'));
   if(d.statut!=='paye'){
     actions.append(elt('p','N’utilisez aucun numéro de carte. Stripe et les portefeuilles ne sont pas connectés à cet aperçu.'),bouton('Simuler un paiement accepté','paye'),bouton('Simuler un refus','refuse','secondary'),bouton('Annuler le paiement','annule','secondary'));
   }else actions.append(elt('p','Montant fictif encaissé : '+fmt(d.paye)+'. Aucune place réelle n’a été bloquée.'));
   actions.append(lien('Voir ce dossier dans le tableau de bord','/vue-gestion/?dossier='+d.id));
   racine.append(ajouter(elt('div','',{class:'layout'}),actions,recap(d,false)));
 }else racine.append(elt('h1','Aucun dossier dans cet onglet'),elt('p','Démarrez un nouveau test depuis le formulaire.'));
 racine.append(ajouter(elt('p','',{class:'back'}),lien('Revenir au formulaire','/reserver/')));
}
afficher();
