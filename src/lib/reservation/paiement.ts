import { ajouterJours, estDateValide, joursEntre } from './dates';

export interface PlanPaiement {
  version: 'chambalade-2026-12-14';
  total_cents: number;
  acompte_cents: number;
  solde_cents: number;
  jour_j30: string;
}

export const pourcentageEnCentimes = (centimes: number, pourcentage: number) => Math.floor((centimes * pourcentage + 50) / 100);

/** Scelle les montants à partir du total définitif, pas du devis partiel. */
export function planPaiement(total: number, arrivee: string, acomptePct: number, soldeJours: number): PlanPaiement | null {
  if (!Number.isSafeInteger(total) || total < 4 || total > 1_000_000 || !estDateValide(arrivee)
    || acomptePct !== 25 || soldeJours !== 30) return null;
  const acompte = pourcentageEnCentimes(total, acomptePct);
  return { version: 'chambalade-2026-12-14', total_cents: total, acompte_cents: acompte, solde_cents: total - acompte, jour_j30: ajouterJours(arrivee, -soldeJours) };
}

export const BAREME_2026_12_14 = Object.freeze([
  { aPartirDeJ: 31, pourcentage: 100 },
  { aPartirDeJ: 15, pourcentage: 50 },
  { aPartirDeJ: 7, pourcentage: 25 },
  { aPartirDeJ: Number.NEGATIVE_INFINITY, pourcentage: 0 },
] as const);

export type EstimationAnnulation =
  | { statut: 'estimation'; montant_cents: number; jours_avant: number; motif: 'bareme_acompte' | 'reloue' | 'rien_encaisse'; pourcentage?: number }
  | { statut: 'a_verifier'; jours_avant: number; motif: 'solde_deja_paye' };

/** Aide à la décision uniquement. Aucun mouvement d'argent et aucun remboursement automatique. */
export function estimerAnnulation(p: PlanPaiement, arrivee: string, annulation: string, paiements: {
  acompteRecu: boolean; soldeRecu: boolean; integralementReloue?: boolean;
}): EstimationAnnulation {
  const j = joursEntre(annulation, arrivee);
  if (!paiements.acompteRecu && !paiements.soldeRecu) return { statut: 'estimation', montant_cents: 0, jours_avant: j, motif: 'rien_encaisse' };
  if (paiements.integralementReloue) return { statut: 'estimation', montant_cents: (paiements.acompteRecu ? p.acompte_cents : 0) + (paiements.soldeRecu ? p.solde_cents : 0), jours_avant: j, motif: 'reloue' };
  if (paiements.soldeRecu) return { statut: 'a_verifier', jours_avant: j, motif: 'solde_deja_paye' };
  const pourcentage = BAREME_2026_12_14.find(t => j >= t.aPartirDeJ)!.pourcentage;
  return { statut: 'estimation', montant_cents: pourcentageEnCentimes(p.acompte_cents, pourcentage), jours_avant: j, motif: 'bareme_acompte', pourcentage };
}
