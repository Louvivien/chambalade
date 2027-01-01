/** Tarifs confirmés par la grille du 14 décembre. Le catalogue ne promet aucun créneau. */
export const extras = {
  serviettes: { fr: 'Location de serviettes de bain', en: 'Bath towel hire', cents: 200, unit: 'piece', max: 24 },
  chiens: { fr: 'Chiens en chambre', en: 'Dogs in private rooms', cents: 500, unit: 'night', max: 6 },
  aliment_cheval: { fr: 'Aliment complémentaire pour cheval', en: 'Supplementary horse feed', cents: 500, unit: 'portion', max: 60 },
  courses_roybon: { fr: 'Courses de la supérette de Roybon', en: 'Groceries from the Roybon shop', cents: 0, unit: 'service', max: 1 },
  courses_intermarche: { fr: 'Livraison de courses · Intermarché', en: 'Grocery delivery · Intermarché', cents: 1000, unit: 'service', max: 1 },
  courses_superu: { fr: 'Livraison de courses · Super U', en: 'Grocery delivery · Super U', cents: 1000, unit: 'service', max: 1 },
} as const;

export const activites = {
  carriere: { fr: 'Location de la carrière', en: 'Arena hire', cents: 1500, unit: 'rider_hour', max: null },
  ptv: { fr: 'Location du PTV', en: 'Obstacle course hire', cents: 2500, unit: 'rider_half_day', max: null },
  forfait_resident: { fr: 'Forfait résident · carrière et PTV', en: 'Guest pass · arena and obstacle course', cents: 2500, unit: 'rider_stay', max: null },
  initiation_carriere: { fr: 'Initiation en carrière', en: 'Introduction in the arena', cents: 4500, unit: 'person', max: 2 },
  initiation_balade: { fr: 'Initiation en balade', en: 'Introductory trail ride', cents: 6000, unit: 'person', max: 2 },
  balade: { fr: 'Balade encadrée (2 à 3 h)', en: 'Guided trail ride (2–3 hours)', cents: 8000, unit: 'person', max: 5 },
  rando_journee: { fr: 'Randonnée à cheval à la journée · pique-nique compris', en: 'Full-day horseback ride · picnic included', cents: 13000, unit: 'person', max: 5 },
  trec_weekend: { fr: 'Week-end TREC · cheval, dortoir et repas prévus', en: 'TREC weekend · horse, dorm bed and listed meals included', cents: 35000, unit: 'package', max: null },
  trec_journee: { fr: 'Journée TREC ou endurance', en: 'TREC or endurance day', cents: null, unit: 'unknown', max: null },
  bagages: { fr: 'Transfert de bagages (5 € + 1,60 €/km)', en: 'Luggage transfer (€5 + €1.60/km)', cents: null, unit: 'unknown', max: null },
} as const;
export type ExtraId = keyof typeof extras;
export type ActiviteId = keyof typeof activites;
export type SouhaitActivite = { id: ActiviteId; date: string; personnes: number; creneau?: string };
export const libelleCatalogue = (id: string, langue: 'fr' | 'en') =>
  (id === 'pique_nique' ? (langue === 'fr' ? 'Pique-nique' : 'Picnic') : Object.hasOwn(extras, id) ? extras[id as ExtraId][langue] : Object.hasOwn(activites, id) ? activites[id as ActiviteId][langue] : undefined);

/** Le forfait d’accès couvre déjà la carrière et le PTV pendant le séjour. */
export const messageConflitForfaitGite = {
  fr: 'Le forfait gîte comprend déjà l’accès à la carrière et au PTV. Choisissez le forfait ou la location à la carte, pas les deux.',
  en: 'The guest package already includes access to the arena and PTV. Choose the package or individual hire, not both.',
} as const;
export function conflitForfaitGite(choix: readonly { id: string }[]): boolean {
  return choix.some(a => a.id === 'forfait_resident') && choix.some(a => a.id === 'carriere' || a.id === 'ptv');
}

/** Créneaux souhaités des locations, sans garantie de disponibilité. */
export function typeCreneauLocation(id: string): 'heure' | 'demi-journee' | null {
  return id === 'carriere' ? 'heure' : id === 'ptv' ? 'demi-journee' : null;
}
export function creneauLocationValide(id: string, creneau?: string): boolean {
  const type = typeCreneauLocation(id);
  return type === 'heure' ? /^([01]\d|2[0-3]):[0-5]\d$/.test(creneau ?? '') : type === 'demi-journee' ? creneau === 'matin' || creneau === 'apres-midi' : true;
}
export function libelleCreneauLocation(creneau: string, fr: boolean): string {
  if (creneau === 'matin') return fr ? 'Matin · 9 h–12 h' : 'Morning · 9 am–noon';
  if (creneau === 'apres-midi') return fr ? 'Après-midi · 14 h–17 h' : 'Afternoon · 2–5 pm';
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(creneau)) return '';
  const [h,m] = creneau.split(':').map(Number);
  const fin = `${String((h+1)%24).padStart(2,'0')}:${String(m).padStart(2,'0')}`;
  return `${creneau} – ${fin}`;
}
