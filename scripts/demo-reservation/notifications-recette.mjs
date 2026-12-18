const origineDemo = 'https://chambalade-reservation-demo.pages.dev';
const euros = n => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(n / 100);
const dateFr = s => new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(s + 'T12:00:00Z'));
export const adresseReponse = 'chambalade@gmail.com';
const expediteur = 'Chambalade <bonjour@reservations.chambalade.fr>';
const echapper = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const ligne = (titre, texte) => [titre, texte];

function contenu({ titre, paragraphes, lignes, action, lien, note = '' }) {
  const texte = [
    'Bonjour,', titre, ...paragraphes,
    lignes.map(([nom, valeur]) => nom + ' : ' + valeur).join('\n'),
    action + ' : ' + lien, note, 'À bientôt à Chambalade,\nL’équipe Chambalade',
  ].filter(Boolean).join('\n\n');
  const paragraphe = x => '<p style="margin:0 0 16px">' + echapper(x) + '</p>';
  const html = '<div lang="fr" style="font:16px/1.6 Arial,sans-serif;color:#243829;max-width:560px;margin:0 auto;padding:24px">'
    + '<h1 style="font-size:25px;line-height:1.2;margin:0 0 20px">' + echapper(titre) + '</h1>'
    + paragraphe('Bonjour,') + paragraphes.map(paragraphe).join('')
    + '<table role="presentation" style="width:100%;margin:0 0 22px;background:#f7f3eb;padding:10px;border-radius:6px">'
    + lignes.map(([nom, valeur]) => '<tr><td style="padding:5px 8px;vertical-align:top">' + echapper(nom) + '</td><td style="padding:5px 8px;text-align:right"><strong>' + echapper(valeur) + '</strong></td></tr>').join('')
    + '</table><p style="margin:0 0 20px"><a href="' + echapper(lien) + '" style="display:inline-block;background:#394c34;color:#fff;text-decoration:none;padding:11px 18px;border-radius:6px;font-weight:bold">' + echapper(action) + '</a></p>'
    + (note ? paragraphe(note) : '') + '<p style="margin:0">À bientôt à Chambalade,<br>L’équipe Chambalade</p></div>';
  return { texte, html, action, lien };
}

/** Génère les deux messages à partir du séjour et de son paiement, sans lire les coordonnées. */
export function notificationsRecette(d, aujourd) {
  if (!d.details_json || d.paye <= 0 || !d.payment_intent_id) return [];
  let details;
  try { details = JSON.parse(d.details_json); } catch { return []; }
  if (!details || !(details.chambres?.length || details.lits > 0)) return [];
  const journal = details.notificationRecette ?? {};
  const solde = d.total - d.paye - (d.solde_paye ?? 0);
  const ref = d.id.slice(0, 8).toUpperCase();
  const dates = [ligne('Référence', ref), ligne('Arrivée', dateFr(d.arrivee)), ligne('Départ', dateFr(d.depart))];
  const lienConfirmation = origineDemo + '/recette-stripe/confirmation/?dossier=' + encodeURIComponent(d.id);
  const lienSolde = origineDemo + '/recette-stripe/paiement/?dossier=' + encodeURIComponent(d.id) + '&type=solde';
  const confirmation = {
    type: 'confirmation',
    envoi: journal.confirmation?.etat ?? null,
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
