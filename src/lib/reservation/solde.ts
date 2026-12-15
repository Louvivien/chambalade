import { estDateValide } from './dates';
import type { PlanPaiement } from './paiement';

interface DevisSolde {
  complet?: boolean;
  provisoire?: boolean;
  total_cents?: number;
  echeancier?: { demande_manuelle_le?: string };
}

/** Pas de relance calculée sur un devis partiel, provisoire ou dont l'acompte n'est pas reçu. */
export function soldeARecevoir(statut: string, acompteRecu: number | null, devis: DevisSolde, plan?: PlanPaiement | null) {
  if (plan && statut === 'confirmee' && acompteRecu === plan.acompte_cents) return { montant: plan.solde_cents, jour: plan.jour_j30 };
  const jour = devis.echeancier?.demande_manuelle_le;
  const total = devis.total_cents;
  if (statut !== 'confirmee' || !devis.complet || devis.provisoire !== false
    || acompteRecu === null || !Number.isSafeInteger(acompteRecu) || acompteRecu < 1
    || total === undefined || !Number.isSafeInteger(total) || total < acompteRecu
    || !jour || !estDateValide(jour)) return null;
  return { montant: total - acompteRecu, jour };
}
