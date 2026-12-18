const origineDemo = 'https://chambalade-reservation-demo.pages.dev';
const euros = n => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(n / 100);
const dateFr = s => new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(s + 'T12:00:00Z'));
const expediteur = 'Chambalade <bonjour@reservations.chambalade.fr>';

/** Aperçus de recette : n'utilise aucune adresse saisie et ne contacte aucun service. */
export function notificationsRecette(d, aujourd) {
  if (!d.details_json || d.paye <= 0 || !d.payment_intent_id) return [];
  let details;
  try { details = JSON.parse(d.details_json); } catch { return []; }
  if (!details || !(details.chambres?.length || details.lits > 0)) return [];
  const journal = details.notificationRecette ?? {};
  const solde = d.total - d.paye - (d.solde_paye ?? 0);
  const ref = d.id.slice(0, 8).toUpperCase();
  const sejour = 'Séjour du ' + dateFr(d.arrivee) + ' au ' + dateFr(d.depart) + '.';
  const lienConfirmation = origineDemo + '/recette-stripe/confirmation/?dossier=' + encodeURIComponent(d.id);
  const lienSolde = origineDemo + '/recette-stripe/paiement/?dossier=' + encodeURIComponent(d.id) + '&type=solde';
  const situationInitiale = d.versement < d.total
    ? 'Acompte : ' + euros(d.versement) + '. Si le solde de ' + euros(d.total - d.versement) + ' n’est pas encore réglé, un lien sera envoyé le ' + dateFr(d.echeance) + ', sans prélèvement automatique.'
    : 'Votre séjour est réglé intégralement : ' + euros(d.total) + '.';
  const confirmation = {
    type: 'confirmation',
    envoi: journal.confirmation?.etat ?? null,
    libelle: 'Confirmation de réservation',
    statut: 'Aperçu après paiement confirmé',
    expediteur,
    sujet: 'Chambalade · Confirmation de réservation ' + ref,
    texte: 'Bonjour,\n\nVotre réservation ' + ref + ' est confirmée. ' + sejour + '\n' + situationInitiale + '\n\nConsulter votre réservation : ' + lienConfirmation + '\n\nÀ bientôt à Chambalade.',
    lien: lienConfirmation,
    action: 'Voir la confirmation de test',
  };
  if (d.versement >= d.total || solde <= 0 || aujourd >= d.arrivee) return [confirmation];
  return [confirmation, {
    type: 'solde',
    envoi: journal.solde?.etat ?? null,
    libelle: 'Rappel du solde',
    statut: aujourd < d.echeance ? 'Prévu le ' + dateFr(d.echeance) + ' (J−30)' : 'Solde arrivé à échéance',
    expediteur,
    sujet: 'Chambalade · Solde de votre séjour ' + ref,
    texte: 'Bonjour,\n\n' + sejour + '\nLe solde de ' + euros(solde) + ' est à régler le ' + dateFr(d.echeance) + '. Aucun prélèvement automatique ne sera effectué.\n\nRégler le solde : ' + lienSolde + '\n\nÀ bientôt à Chambalade.',
    lien: lienSolde,
    action: 'Ouvrir le lien de paiement de test',
  }];
}
