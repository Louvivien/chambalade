const origineDemo = 'https://chambalade-reservation-demo.pages.dev';
const euros = n => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(n / 100);
const dateFr = s => new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(s + 'T12:00:00Z'));
export const adresseReponse = 'chambalade@gmail.com';
const expediteur = 'Chambalade <bonjour@reservations.chambalade.fr>';
const echapper = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const ligne = (titre, texte) => [titre, texte];

function contenu({ titre, paragraphes, lignes, action, lien, note = '', locale = 'fr' }) {
  const texte = [
    (locale==='en'?'Hello,':'Bonjour,'), titre, ...paragraphes,
    lignes.map(([nom, valeur]) => nom + ' : ' + valeur).join('\n'),
    action + ' : ' + lien, note, (locale==='en'?'See you soon at Chambalade,\nThe Chambalade team':'À bientôt à Chambalade,\nL’équipe Chambalade'),
  ].filter(Boolean).join('\n\n');
  const paragraphe = x => '<p style="margin:0 0 16px">' + echapper(x) + '</p>';
  const html = '<table role="presentation" lang="' + locale + '" width="100%" cellspacing="0" cellpadding="0" style="background:#f4ede1"><tr><td align="center" style="padding:16px 8px">'
    + '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background:#ffffff;border:1px solid #e8dfd0;border-radius:12px">'
    + '<tr><td style="padding:20px 24px;background:#394c34;border-radius:11px 11px 0 0;color:#ffffff;font:26px/1.2 Georgia,serif">Chambalade</td></tr>'
    + '<tr><td style="font:16px/1.6 Arial,sans-serif;color:#243829;padding:24px 20px">'
    + '<h1 style="font:normal 27px/1.2 Georgia,serif;margin:0 0 18px">' + echapper(titre) + '</h1>'
    + paragraphe(locale==='en'?'Hello,':'Bonjour,') + paragraphes.map(paragraphe).join('')
    + '<table role="presentation" style="width:100%;margin:0 0 22px;background:#f7f3eb;padding:10px;border-radius:6px">'
    + lignes.map(([nom, valeur]) => '<tr><td style="padding:5px 8px;vertical-align:top">' + echapper(nom) + '</td><td style="padding:5px 8px;text-align:right"><strong>' + echapper(valeur) + '</strong></td></tr>').join('')
    + '</table><p style="margin:0 0 20px"><a href="' + echapper(lien) + '" style="display:inline-block;background:#394c34;color:#fff;text-decoration:none;padding:13px 20px;border-radius:6px;font-weight:bold">' + echapper(action) + '</a></p>'
    + (note ? paragraphe(note) : '') + '<p style="margin:0">' + (locale==='en'?'See you soon at Chambalade,<br>The Chambalade team':'À bientôt à Chambalade,<br>L’équipe Chambalade') + '</p></td></tr></table></td></tr></table>';
  return { texte, html, action, lien };
}

/** Génère les deux messages à partir du séjour et de son paiement, sans lire les coordonnées. */
export function notificationsRecette(d, aujourd) {
  if (!d.details_json || d.paye <= 0 || !d.payment_intent_id) return [];
  let details;
  try { details = JSON.parse(d.details_json); } catch { return []; }
  if (!details || !(details.chambres?.length || details.lits > 0)) return [];
  if (details.annule) return [];
  const journal = details.notificationRecette ?? {};
  const journalBoite = details.notificationBoite ?? {};
  const etatBoite = x => ['accepte','en_cours','non_confirme'].includes(x?.etat) ? x.etat : null;
  const solde = d.total - d.paye - (d.solde_paye ?? 0);
  const ref = d.id.slice(0, 8).toUpperCase();
  if(details.langue==='en'){
    const dateEn=s=>new Intl.DateTimeFormat('en-GB',{dateStyle:'long',timeZone:'UTC'}).format(new Date(s+'T12:00:00Z'));
    const money=n=>new Intl.NumberFormat('en-GB',{style:'currency',currency:'EUR'}).format(n/100);
    const dateDue=d.echeance?dateEn(d.echeance):'';
    const dates=[ligne('Reference',ref),ligne('Check-in',dateEn(d.arrivee)),ligne('Check-out',dateEn(d.depart))];
    const common={expediteur,repondreA:adresseReponse};
    const pay=origineDemo+'/recette-stripe/paiement/?dossier='+encodeURIComponent(d.id)+'&type=solde&lang=en';
    const conf=origineDemo+'/recette-stripe/confirmation/?dossier='+encodeURIComponent(d.id)+'&lang=en';
    const initial={...common,type:'confirmation',envoi:journal.confirmation?.etat??null,envoiBoite:etatBoite(journalBoite.confirmation),libelle:'Booking confirmation',statut:'After payment is confirmed',sujet:'Chambalade: your booking is confirmed ('+ref+')',...contenu({locale:'en',titre:'Your stay at Chambalade is confirmed',paragraphes:['Thank you for booking. Here are the details of your stay.'],lignes:[...dates,ligne('Total',money(d.total)),ligne(d.versement<d.total?'Deposit paid':'Amount paid',money(d.versement)),...(d.versement<d.total?[ligne('Balance due',money(d.total-d.versement)),ligne('Due date',dateDue)]:[])],action:'View my booking',lien:conf,note:d.versement<d.total?'We will email you a payment link on '+dateDue+'. Nothing will be charged automatically.':'You have paid in full. There is nothing else to pay for this booking.'})};
    if(d.versement>=d.total||solde<=0||aujourd>=d.arrivee)return [initial];
    return [initial,{...common,type:'solde',envoi:journal.solde?.etat??null,envoiBoite:etatBoite(journalBoite.solde),libelle:'Balance reminder',statut:aujourd<d.echeance?'Scheduled for '+dateDue:'Balance due',sujet:'Chambalade: '+money(solde)+' remaining for your stay',...contenu({locale:'en',titre:'Pay the balance for your stay',paragraphes:['Your stay is coming up. Please pay the remaining '+money(solde)+' by '+dateDue+'.'],lignes:[...dates,ligne('Balance due',money(solde)),ligne('Due date',dateDue)],action:'Pay my balance',lien:pay,note:'Payment is made online. Nothing will be charged automatically.'})}];
  }
  const dates = [ligne('Référence', ref), ligne('Arrivée', dateFr(d.arrivee)), ligne('Départ', dateFr(d.depart))];
  const lienConfirmation = origineDemo + '/recette-stripe/confirmation/?dossier=' + encodeURIComponent(d.id);
  const lienSolde = origineDemo + '/recette-stripe/paiement/?dossier=' + encodeURIComponent(d.id) + '&type=solde';
  const confirmation = {
    type: 'confirmation',
    envoi: journal.confirmation?.etat ?? null,
    envoiBoite: etatBoite(journalBoite.confirmation),
    libelle: 'Confirmation de réservation',
    statut: 'Aperçu après paiement confirmé',
    expediteur,
    repondreA: adresseReponse,
    sujet: 'Chambalade : votre réservation est confirmée (' + ref + ')',
    ...contenu({
      titre: 'Votre séjour à Chambalade est confirmé',
      paragraphes: ['Merci pour votre réservation. Voici le récapitulatif de votre séjour.'],
      lignes: [...dates, ligne('Total du séjour', euros(d.total)),
        ligne(d.versement < d.total ? 'Acompte reçu' : 'Montant réglé', euros(d.versement)),
        ...(d.versement < d.total ? [ligne('Solde à régler', euros(d.total - d.versement)), ligne('Échéance du solde', dateFr(d.echeance))] : [])],
      action: 'Voir ma réservation',
      lien: lienConfirmation,
      note: d.versement < d.total
        ? 'Le ' + dateFr(d.echeance) + ', vous recevrez un lien pour régler le solde. Aucun prélèvement automatique ne sera effectué.'
        : 'Votre séjour est réglé intégralement. Vous n’avez rien d’autre à payer pour cette réservation.',
    }),
  };
  if (d.versement >= d.total || solde <= 0 || aujourd >= d.arrivee) return [confirmation];
  return [confirmation, {
    type: 'solde',
    envoi: journal.solde?.etat ?? null,
    envoiBoite: etatBoite(journalBoite.solde),
    libelle: 'Rappel du solde',
    statut: aujourd < d.echeance ? 'Prévu le ' + dateFr(d.echeance) + ' (J−30)' : 'Solde arrivé à échéance',
    expediteur,
    repondreA: adresseReponse,
    sujet: 'Chambalade : il vous reste ' + euros(solde) + ' à régler',
    ...contenu({
      titre: 'Régler le solde de votre séjour',
      paragraphes: ['Votre séjour approche. Il vous reste ' + euros(solde) + ' à régler au plus tard le ' + dateFr(d.echeance) + '.'],
      lignes: [...dates, ligne('Solde à régler', euros(solde)), ligne('Échéance', dateFr(d.echeance))],
      action: 'Régler mon solde',
      lien: lienSolde,
      note: 'Le paiement s’effectue en ligne. Aucun prélèvement automatique ne sera effectué.',
    }),
  }];
}
