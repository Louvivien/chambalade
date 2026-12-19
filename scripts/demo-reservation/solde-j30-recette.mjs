/** Le serveur choisit les rappels exigibles selon la date à Paris. */
export function dateEcheancesParis(horloge) {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(horloge);
}
const selectionBase = `
 SELECT d.id FROM dossiers_recette d
 LEFT JOIN soldes_recette s ON s.id = d.id
 WHERE d.echeance = ? AND d.arrivee > ?
   AND d.paye = d.versement AND d.paye > 0 AND d.versement < d.total
   AND d.payment_intent_id IS NOT NULL AND COALESCE(s.paye, 0) = 0
   AND d.details_json IS NOT NULL
   AND COALESCE(json_extract(d.details_json, '$.annule'), 0) = 0
   AND (COALESCE(json_array_length(d.details_json, '$.chambres'), 0) > 0 OR COALESCE(json_extract(d.details_json, '$.lits'), 0) > 0)
`;
export const selectionSoldesJ30=selectionBase+` AND json_extract(d.details_json, '$.notificationRecette.solde') IS NULL ORDER BY d.id LIMIT 24`;
const selectionBoites=selectionBase+` AND json_extract(d.details_json, '$.notificationPrivee') IS NOT NULL AND json_extract(d.details_json, '$.notificationBoite.solde') IS NULL ORDER BY d.id LIMIT 12`;

export async function verifierEcheancesJ30(db, maintenant, envoyer, lectureSeule = true, boitesReelles = false) {
 const date = dateEcheancesParis(maintenant);
 const { results } = await db.prepare(boitesReelles ? selectionBoites : selectionSoldesJ30).bind(date, date).all();
 const bilan = { date, dossiersEligibles: results.length, acceptes: 0, ignores: 0, echecs: 0 };
 if (lectureSeule) return bilan;
 for (const { id } of results) {
  let etat;
  try { etat = await envoyer(id, date); } catch { etat = 'echec'; }
  if (etat === 'accepte') bilan.acceptes++;
  else if (etat === 'echec') bilan.echecs++;
  else bilan.ignores++;
 }
 return bilan;
}
