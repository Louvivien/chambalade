export const versionPolitique = 'acompte50-annulation15';
export const acomptePct = 50;
export const joursSolde = 30;
const jourMs = 86_400_000;
const minuitUtc = jour => Date.parse(jour + 'T00:00:00Z');
export const dateParisRecette = date => new Intl.DateTimeFormat('sv-SE', {
 timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(date);
export function repartitionRecette(total, arrivee, aujourdHui) {
 const echeance = new Date(minuitUtc(arrivee) - joursSolde*jourMs).toISOString().slice(0,10);
 const versement = aujourdHui >= echeance ? total : Math.ceil(total/2);
 return { echeance, versement, solde: total - versement };
}
export function appliquerEcheancierRecette(devis, arrivee, aujourdHui = dateParisRecette(new Date())) {
 const p = repartitionRecette(devis.total_cents, arrivee, aujourdHui);
 devis.acompte_cents = devis.complet ? p.versement : null;
 if (aujourdHui >= p.echeance) delete devis.echeancier;
 else devis.echeancier = { pourcentage_acompte: acomptePct,
  solde_cents: devis.complet ? p.solde : null, demande_manuelle_le: p.echeance };
}
// Une estimation uniquement : ni annulation, ni envoi, ni mouvement d’argent.
export function estimerRemboursementRecette(d, annulation, reloue) {
 if (d.versionPolitique !== versionPolitique) return null;
 const j = (minuitUtc(d.arrivee) - minuitUtc(annulation))/jourMs;
 if (!Number.isInteger(j) || !d.paye) return null;
 if (reloue && j <= 30) return { montant: d.paye };
 const pourcentage = j > 30 ? 100 : j >= 15 ? 50 : 0;
 if (!pourcentage) return { montant: 0 };
 const base = j <= 30 ? d.paye : Math.min(d.initialPaye, d.versement);
 return { montant: Math.floor((base*pourcentage + 50)/100) };
}

export const reglesRecette = {
 fr: {
  paiement: ['Plus de 30 jours avant l’arrivée : acompte de 50 % à la réservation. 30 jours avant l’arrivée, nous vous envoyons un lien pour confirmer la réservation et régler les 50 % restants, sans prélèvement automatique.', '30 jours ou moins avant l’arrivée : la totalité du séjour doit être réglée à la réservation.'],
  annulation: ['Plus de 30 jours avant l’arrivée : 100 % de l’acompte est remboursé.', 'De 15 à 30 jours avant l’arrivée : nous remboursons 50 % du montant versé : 50 % du prix du séjour s’il a été payé en totalité, ou 50 % de l’acompte si seul l’acompte a été versé.', 'Moins de 15 jours avant l’arrivée : aucun remboursement.', 'À 30 jours ou moins, si nous parvenons à relouer votre hébergement pour les dates réservées, nous vous remboursons l’intégralité du paiement.'],
 },
 en: {
  paiement: ['More than 30 days before arrival: 50% deposit when you book. We email a link to confirm your booking and pay the remaining 50% 30 days before arrival. There is no automatic charge.', '30 days or less before arrival: pay for the entire stay when you book.'],
  annulation: ['More than 30 days before arrival: 100% of the deposit is refunded.', '15 to 30 days before arrival: we refund 50% of the amount paid: 50% of the stay price if paid in full, or 50% of the deposit if only the deposit was paid.', 'Less than 15 days before arrival: no refund.', 'If we rebook the accommodation for your reserved dates, we refund your full payment when you cancel 30 days or less before arrival.'],
 },
};
