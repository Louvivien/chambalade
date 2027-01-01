import { appliquerEcheancierRecette, dateParisRecette, repartitionRecette } from './politique-recette.mjs';
import { conflitsStock } from './stock-recette.mjs';
import tarifsDemo from './tarifs-demo.json';
import donnees from '../../src/generated/reservation.json';
import { parseReservationConfig } from '../../src/lib/reservation/config';
import { calculerDevis } from '../../src/lib/reservation/devis';
import { validerSejour } from '../../src/lib/reservation/disponibilites';
import { nuits as nuitsDuSejour } from '../../src/lib/reservation/dates';
import type { DemandeSejour } from '../../src/lib/reservation/types';

const config = parseReservationConfig(donnees);
// Démo isolée : ces réponses n'atteignent jamais un serveur.
const premiere = '2027-05-01';
const taxe = tarifsDemo.taxeSejourRoybon;
function estimerTaxeRoybon(d: DemandeSejour) {
  if (d.arrivee < taxe.du || d.depart > taxe.au || config.quote.room_pricing !== 'per_room_night') return undefined;
  const nbNuits = nuitsDuSejour(d.arrivee, d.depart).length;
  if (!nbNuits) return undefined;
  const taxeOccupant = (prixCents: number, places: number) => {
    if (prixCents < taxe.seuilNuiteeCents * places) return 0;
    const part = Math.min(taxe.plafondCents, Math.round(prixCents * taxe.tauxPct / (100 * places)));
    return part + Math.round(part * taxe.departementPct / 100);
  };
  const chambres = d.chambres.map(id => ({ capacite: config.units[id].capacity_people, prix: config.prices[config.units[id].price].amount_cents }));
  const prixLit = config.prices.dortoir.amount_cents;
  if (chambres.some(x => x.prix === null) || (d.litsDortoir && prixLit === null)) return undefined;
  // Sans répartition adulte/mineur par chambre, ne chiffrer que si toute répartition possible donne le même total.
  const montants = new Set<number>();
  const repartir = (i: number, adultes: number, enfants: number, montant: number) => {
    if (montants.size > 1) return;
    if (i === chambres.length) {
      if (adultes + enfants <= d.litsDortoir) montants.add(montant + adultes * (prixLit === null ? 0 : taxeOccupant(prixLit, 1)));
      return;
    }
    const { capacite, prix } = chambres[i];
    for (let a = 0; a <= Math.min(adultes, capacite); a++) {
      for (let e = 0; e <= Math.min(enfants, capacite-a); e++) {
        if (a+e < 1) continue;
        repartir(i+1, adultes-a, enfants-e, montant + a * taxeOccupant(prix!, a+e));
      }
    }
  };
  repartir(0, d.adultes, d.enfants, 0);
  if (montants.size !== 1) return undefined;
  const parNuit = [...montants][0];
  // Un tarif par adulte affiché n'est défendable que pour une chambre ou le dortoir seul.
  const uniforme = chambres.length + Number(d.litsDortoir > 0) === 1;
  return { totalCents: parNuit * nbNuits, prixUnitaireCents: uniforme && d.adultes > 0 ? parNuit / d.adultes : null };
}
let fournirJeton: ((jeton: string) => void) | undefined;
window.turnstile = {
  render: (_cible, options) => {
    const callback = options.callback;
    fournirJeton = typeof callback === 'function' ? jeton => callback(jeton) : undefined;
    queueMicrotask(() => fournirJeton?.('chambalade-demo'));
    return 'chambalade-demo';
  },
  reset: () => queueMicrotask(() => fournirJeton?.('chambalade-demo')),
};
const reseauRecette=window.fetch.bind(window);
const modeApercu=document.documentElement.dataset.quotePreview;
const devisLocal=modeApercu==='en'||modeApercu==='fr';
const langueReservation=document.documentElement.lang==='en'?'en':'fr';

type NuitStock={nuit:string,libres:Record<string,number|null>};
const lecturesStock=new Map<string,{jusqua:number,donnees:Promise<NuitStock[]>}>();
function lireStock(du:string,au:string){
 const key=du+':'+au,now=Date.now();
 for(const [k,v] of lecturesStock)if(v.jusqua<=now)lecturesStock.delete(k);
 const v=lecturesStock.get(key);if(v)return v.donnees;
 const donnees=reseauRecette('/recette-stripe/api/disponibilites?'+new URLSearchParams({du,au}),{cache:'no-store'}).then(async r=>{
  if(!r.ok)throw Error('Disponibilités non vérifiables');
  const data=await r.json();if(!Array.isArray(data.nuits))throw Error('Disponibilités non vérifiables');
  return data.nuits as NuitStock[];
 }).catch(e=>{if(lecturesStock.get(key)?.donnees===donnees)lecturesStock.delete(key);throw e;});
 lecturesStock.set(key,{jusqua:now+5000,donnees});
 return donnees;
}

window.fetch = async (entree, init) => {
  const url = new URL(typeof entree === 'string' || entree instanceof URL ? entree : entree.url, location.href);
  if (url.origin !== location.origin) return Response.json({}, { status: 404 });
  if (url.pathname === '/api/disponibilites') {
    if(devisLocal)return Response.json({nuits:nuitsDuSejour(url.searchParams.get('du')??'',url.searchParams.get('au')??'').map(nuit=>({nuit,libres:{chambre_privee:1,chambre_2:1,chambre_3:1,dortoir:6,paddocks:30}}))});
    const r=await reseauRecette('/recette-stripe/api/disponibilites'+url.search,{cache:'no-store'});
    if(!r.ok)return r;
    const data=await r.json();
    // Le calendrier partagé attend un nombre pour ne pas rendre la date non sélectionnable.
    // 30 = borne technique de saisie du formulaire de test, pas une capacité de Chambalade.
    if(data.paddocksVerifies===false)for(const n of data.nuits)n.libres.paddocks=30;
    return Response.json(data);
  }
  if (url.pathname !== '/api/devis' && url.pathname !== '/api/demandes') return Response.json({}, { status: 404 });
  const soumission = url.pathname.endsWith('/demandes');
  const body = JSON.parse(String(init?.body));
  const demande: DemandeSejour = soumission ? body.sejour : body;
  // La démo réutilise les trois champs existants ; le troisième représente une demande de bagages, jamais une livraison à 10 €.
  const { courses_roybon = 0, courses_intermarche = 0, courses_superu = 0, ...autresOptions } = demande.options ?? {};
  const avecBagages = courses_superu > 0;
  const sejour: DemandeSejour = { ...demande, options: autresOptions, activites: demande.activites?.map(a => a.id === 'forfait_resident' ? { ...a, date: demande.arrivee } : a) };
  const erreurs = validerSejour(config, sejour, '2026-12-14', { activitesDemo: tarifsDemo.activitesDemo }).filter(e => e.code !== 'trop_tot');
  if ([[courses_roybon, 1], [courses_intermarche, 1], [courses_superu, 1]].some(([nombre, maximum]) => !Number.isInteger(nombre) || nombre < 0 || nombre > maximum)) {
    erreurs.push({ code: 'option_invalide', message: 'Vérifiez le nombre de livraisons ou la demande de transfert.' });
  }
  if (sejour.arrivee < premiere) erreurs.push({ code: 'trop_tard', message: 'Date antérieure à l’ouverture fictive.' });
  if (erreurs.length) return Response.json({ erreurs:langueReservation==='en'?erreurs.map(e=>({...e,message:'Please check your dates, guest numbers and selected options.'})):erreurs }, { status: 422 });
  const taxeSejourDemo = estimerTaxeRoybon(sejour);
  const devis = calculerDevis(config, {
    ...sejour,
    options: { ...autresOptions, courses_roybon, courses_intermarche },
    activites: [...(sejour.activites ?? []), ...(avecBagages ? [{ id: 'bagages' as const, date: sejour.arrivee, personnes: courses_superu }] : [])],
  }, { chiffrerChevauxSurDemande: true, optionsSurDemande: ['courses_roybon', 'courses_intermarche'], activitesDemo: tarifsDemo.activitesDemo, taxeSejourDemo });
  appliquerEcheancierRecette(devis, sejour.arrivee);
  if (avecBagages) {
    const ligne = devis.lignes.find(l => l.id === 'bagages');
    if (ligne) delete ligne.date;
  }
  // Tarif indicatif de la démo, sans confirmer automatiquement l’activité.
  for (const ligne of devis.lignes) {
    if (ligne.id === 'forfait_resident') {
      ligne.prix_unitaire_cents = tarifsDemo.forfaitGiteCents;
      delete ligne.date;
    }
  }
  // Le linge de lit déjà compris est signalé dans l’hébergement, pas comme ligne du devis.
  devis.lignes = devis.lignes.filter(ligne => ligne.id !== 'draps_dortoir' || ligne.statut !== 'incluse');

  if (!soumission && devisLocal)return Response.json({ok:true,devis,disponibilite:{erreurs:[]}});
  if (!soumission) {
    try{
      const data=await lireStock(sejour.arrivee,sejour.depart);
      const erreurs=conflitsStock(sejour,data.map(({nuit,libres})=>({nuit,...libres})));
      return Response.json({ok:true,devis,disponibilite:{erreurs}});
    }catch{
      return Response.json({ok:true,devis,disponibilite:{erreurs:[{code:'indisponible',message:'Disponibilités non vérifiées pour le moment. Elles seront contrôlées avant tout paiement.'}]}});
    }
  }
  // Les options non confirmées ne peuvent pas encore être payées. Expliquer le refus avant de créer un dossier de test.
  if (!devis.complet) return Response.json({erreurs:[{code:'option_a_confirmer',message:'Certaines activités ou options doivent encore être confirmées par Chambalade. Aucun paiement n’a été lancé. Retirez ces options pour réserver maintenant, ou contactez-nous pour organiser votre séjour.'}]},{status:422});
  if(soumission&&devisLocal)return Response.json({erreurs:[{code:'paiement_non_disponible',message:modeApercu==='en'?'Payment is not available in the English preview.':'Aucun envoi ni paiement dans cet aperçu.'}]},{status:422});
  const rep=await reseauRecette('/recette-stripe/api/dossiers',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...sejour,langue:langueReservation,aliasRecette:{prenom:body.contact?.prenom,nom:body.contact?.nom},contactRecette:{publicTest:body.consentement===true,email:body.contact?.email,telephone:body.contact?.telephone??'',message:body.contact?.message??''}})});
  const result=await rep.json();
  if(rep.status!==201 || !/^[a-f0-9-]{36}$/.test(result.id??'')){
    if(rep.status===409)lecturesStock.clear();
    return Response.json({erreurs:Array.isArray(result.erreurs)&&result.erreurs.length>0?result.erreurs:[{code:'paiement_non_disponible',message:result.message??'Paiement de test non disponible.'}]},{status:rep.status===409?409:422});
  }
  location.assign('/recette-stripe/paiement/?dossier='+result.id+(langueReservation==='en'?'&lang=en':''));
  return new Promise<Response>(()=>{});
};



// Les deux parcours avec hébergement partagent le même calendrier et la même règle.
function afficherConditionSelonArrivee() {
  const arrivee = document.querySelector<HTMLElement>('#date-arrivee');
  const conditions = document.querySelector<HTMLElement>('#formulaire [aria-label="Conditions de réservation"]');
  const regles = conditions?.querySelector('ul');
  if (!arrivee || !conditions || !regles) return;
  const texte = document.createElement('p');
  texte.setAttribute('role', 'status');
  texte.hidden = true;
  regles.after(texte);
  const format = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: 'UTC' });
  const actualiser = () => {
    const iso = arrivee.dataset.iso;
    const date = iso && new Date(iso + 'T12:00:00Z');
    if (!iso || !date || Number.isNaN(date.getTime())) {
      regles.hidden = false;
      texte.hidden = true;
      texte.textContent = '';
      return;
    }
    const aujourdhui = dateParisRecette(new Date());
    const { echeance } = repartitionRecette(0, iso, aujourdhui);
    regles.hidden = true;
    texte.hidden = false;
    texte.textContent = aujourdhui >= echeance
      ? 'Vous réglez la totalité du prix du séjour au moment de réserver.'
      : 'Vous payez 50 % du prix du séjour au moment de la réservation. Le ' +
        format.format(new Date(echeance + 'T12:00:00Z')).replace(/^1(?= )/, '1er') +
        ' (30 jours avant votre arrivée), vous recevrez un lien par e-mail pour régler le solde de 50 %.';
  };
  new MutationObserver(actualiser).observe(arrivee, { attributes: true, attributeFilter: ['data-iso'] });
  window.addEventListener('focus', actualiser);
  actualiser();
}
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', afficherConditionSelonArrivee, { once: true });
} else {
  afficherConditionSelonArrivee();
}
