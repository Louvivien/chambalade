import { dateCourte, euros, langue } from './formats';
import { libelleCatalogue, libelleCreneauLocation } from '../reservation/catalogue';
import type { ErreurApi } from './messages';

/** Forme du devis renvoyé par l’API (voir src/lib/reservation/devis.ts). */
export interface LigneApi { id: string; date?: string; creneau?: string; repas?: { date: string; personnes: number }[]; unite?: string; quantite: number; prix_unitaire_cents: number | null; total_cents: number | null; statut: 'calculee' | 'incluse' | 'a_confirmer' }
export interface DevisApi { nuits: number; lignes: LigneApi[]; total_cents: number; complet: boolean; provisoire: boolean; acompte_cents: number | null; echeancier?: { pourcentage_acompte: number; solde_cents: number | null; demande_manuelle_le: string } }

export interface TextesDevis { taxSummaryOnly?: boolean; pending: string; included: string; lines: Record<string, string>; roomNightUnits?: { one: string; many: string }; taxPendingDetail?: string; taxMixedDetail?: string; taxNightUnits?: { adult: string; adults: string; night: string; nights: string }; extraQuantityUnits?: Record<string, { one: string; many: string }>; dormNightUnits?: { bed: string; beds: string; night: string; nights: string }; luggageUnits?: { one: string; many: string }; luggagePendingDetail?: string; giteEstimate?: boolean; activityEstimateIds?: readonly string[]; deliveryPendingUnit?: string; dogNightUnits?: { dog: string; dogs: string; night: string; nights: string }; horseNightUnits?: { horse: string; horses: string; night: string; nights: string } }
export interface LigneVue { cle: string; libelle: string; detail: string | null; montant: string; aConfirmer: boolean }

/** Les lignes à afficher : libellé tiré du contenu, jamais un prix décidé ici. */
export function lignesVue(devis: DevisApi, textes: TextesDevis, nomsUnites: Record<string, string>): LigneVue[] {
  return devis.lignes.map((l, i) => {
    const libelle = textes.lines[l.id] ?? libelleCatalogue(l.id, langue()) ?? l.id;
    // Le nom de la chambre n'est utile que s'il apporte quelque chose au libellé de la ligne.
    const nom = l.unite && nomsUnites[l.unite] !== libelle ? nomsUnites[l.unite] : null;
    const nuitsChambre = l.unite && l.quantite === devis.nuits ? textes.roomNightUnits : undefined;
    const quantite = nuitsChambre ? `${l.quantite} ${l.quantite === 1 ? nuitsChambre.one : nuitsChambre.many}` : String(l.quantite);
    const transfert = l.id === 'bagages' && textes.luggageUnits ? `${l.quantite} ${l.quantite === 1 ? textes.luggageUnits.one : textes.luggageUnits.many}` : null;
    const estimationGite = ((l.id === 'forfait_resident' && textes.giteEstimate) || textes.activityEstimateIds?.includes(l.id)) && l.statut === 'a_confirmer' && l.prix_unitaire_cents !== null
      ? `${l.quantite} × ${euros(l.prix_unitaire_cents)} = ${euros(l.quantite * l.prix_unitaire_cents)} (estimation)` : null;
    const unitesChien = l.id === 'chiens' ? textes.dogNightUnits : undefined;
    const nombreChiens = unitesChien && devis.nuits > 0 ? l.quantite / devis.nuits : 0;
    const chiensNuits = unitesChien && Number.isInteger(nombreChiens) && nombreChiens > 0
      ? `${nombreChiens} ${nombreChiens === 1 ? unitesChien.dog : unitesChien.dogs} × ${devis.nuits} ${devis.nuits === 1 ? unitesChien.night : unitesChien.nights}`
      : null;
    const unitesCheval = l.id === 'cheval' ? textes.horseNightUnits : undefined;
    const nombreChevaux = unitesCheval && devis.nuits > 0 ? l.quantite / devis.nuits : 0;
    const chevauxNuits = unitesCheval && Number.isInteger(nombreChevaux) && nombreChevaux > 0
      ? `${nombreChevaux} ${nombreChevaux === 1 ? unitesCheval.horse : unitesCheval.horses} × ${devis.nuits} ${devis.nuits === 1 ? unitesCheval.night : unitesCheval.nights}`
      : null;
    const livraison = l.id === 'courses_intermarche' && l.statut === 'a_confirmer' && l.prix_unitaire_cents !== null && textes.deliveryPendingUnit
      ? `${euros(l.prix_unitaire_cents)} ${textes.deliveryPendingUnit}` : null;
    const unitesDortoir = l.id === 'dortoir' ? textes.dormNightUnits : undefined;
    const nombreLits = unitesDortoir && devis.nuits > 0 ? l.quantite / devis.nuits : 0;
    const litsNuits = unitesDortoir && Number.isInteger(nombreLits) && nombreLits > 0
      ? `${nombreLits} ${nombreLits === 1 ? unitesDortoir.bed : unitesDortoir.beds} × ${devis.nuits} ${devis.nuits === 1 ? unitesDortoir.night : unitesDortoir.nights}`
      : null;
    const unitesOption = textes.extraQuantityUnits?.[l.id];
    const quantiteOption = unitesOption ? `${l.quantite} ${l.quantite === 1 ? unitesOption.one : unitesOption.many}` : null;
    const unitesTaxe = l.id === 'taxe_sejour' ? textes.taxNightUnits : undefined;
    const adultes = unitesTaxe && devis.nuits > 0 ? l.quantite / devis.nuits : 0;
    const adultesNuits = unitesTaxe && Number.isInteger(adultes) && adultes > 0
      ? `${adultes} ${adultes === 1 ? unitesTaxe.adult : unitesTaxe.adults} × ${devis.nuits} ${devis.nuits === 1 ? unitesTaxe.night : unitesTaxe.nights}`
      : null;
    const texteTaxe = l.id === 'taxe_sejour' ? (l.statut === 'a_confirmer' ? textes.taxPendingDetail
      : l.prix_unitaire_cents === null ? textes.taxMixedDetail : null) : null;
    const detail = [nom, transfert, l.id === 'bagages' && l.statut === 'a_confirmer' ? textes.luggagePendingDetail : null, estimationGite, livraison, texteTaxe, l.date ? `${dateCourte(l.date)}${l.creneau ? ` · ${libelleCreneauLocation(l.creneau, langue() === 'fr')}` : ''} · ×${l.quantite}` : null, ...(l.repas ?? []).map(r => `${dateCourte(r.date)} · ×${r.personnes}`), l.statut === 'calculee' && l.prix_unitaire_cents !== null ? `${litsNuits ?? chiensNuits ?? chevauxNuits ?? adultesNuits ?? quantiteOption ?? quantite} × ${euros(l.prix_unitaire_cents)}` : null].filter(Boolean).join(' · ') || null;
    return {
      cle: `${l.id}-${l.unite ?? i}`,
      libelle,
      detail: l.id === 'taxe_sejour' && textes.taxSummaryOnly ? null : detail,
      montant: l.statut === 'incluse' ? textes.included : l.statut === 'a_confirmer' || l.total_cents === null ? textes.pending : euros(l.total_cents),
      aConfirmer: l.statut === 'a_confirmer',
    };
  });
}

/** Messages de disponibilité renvoyés par /api/devis, tels quels (l’API les écrit déjà en français). */
export const messagesDisponibilite = (erreurs: ErreurApi[], traduire: (e: ErreurApi) => string | null = e => e.message ?? null): string[] =>
  erreurs.map(traduire).filter((m): m is string => m !== null);

/** Nom court d’une unité pour le détail d’une ligne : « Chambre 2 » à partir de « Chambre 2, un lit double… ». */
export const nomCourt = (libelle: string) => libelle.split(',')[0];

