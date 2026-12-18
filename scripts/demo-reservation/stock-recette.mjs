
/** Utilisé dans la lecture ET dans l'INSERT atomique de la recette ; seules les nuits [arrivée, départ) occupent le stock. */
export const INVENTAIRE = `WITH RECURSIVE nuits(nuit) AS (
 SELECT ?1 WHERE ?1 < ?2
 UNION ALL SELECT date(nuit,'+1 day') FROM nuits WHERE date(nuit,'+1 day') < ?2
), etat AS (
 SELECT n.nuit,
   CASE WHEN n.nuit >= ?3 THEN 1 ELSE 0 END AS ouvert,
   COALESCE(SUM(EXISTS(SELECT 1 FROM json_each(d.details_json,'$.chambres') WHERE value='chambre_privee')),0) AS privee,
   COALESCE(SUM(EXISTS(SELECT 1 FROM json_each(d.details_json,'$.chambres') WHERE value='chambre_2')),0) AS ch2,
   COALESCE(SUM(EXISTS(SELECT 1 FROM json_each(d.details_json,'$.chambres') WHERE value='chambre_3')),0) AS ch3,
   COALESCE(SUM(json_extract(d.details_json,'$.lits')),0) AS lits,
   COALESCE(SUM(json_extract(d.details_json,'$.chevaux')),0) AS chevaux
 FROM nuits n LEFT JOIN dossiers_recette d ON d.arrivee<=n.nuit AND d.depart>n.nuit AND d.details_json IS NOT NULL
 AND (d.paye>0 OR (COALESCE(json_extract(d.details_json,'$.stockLibere'),0)=0
  AND (d.session_id IS NOT NULL OR json_extract(d.details_json,'$.stockVerrou')=1
   OR d.cree >= strftime('%Y-%m-%dT%H:%M:%fZ','now','-15 minutes'))))
 GROUP BY n.nuit
)`;
export const LIRE_STOCK=INVENTAIRE+` SELECT nuit,
 max(0,ouvert-privee) AS chambre_privee,max(0,ouvert-ch2) AS chambre_2,max(0,ouvert-ch3) AS chambre_3,
 max(0,6*ouvert-lits) AS dortoir,max(0,2*ouvert-chevaux) AS paddocks FROM etat ORDER BY nuit`;
export const INSERER=INVENTAIRE+`
 INSERT INTO dossiers_recette(id,arrivee,depart,total,versement,echeance,details_json)
 SELECT ?4,?1,?2,?5,?6,?7,?8
 WHERE EXISTS(SELECT 1 FROM etat)
 AND NOT EXISTS(SELECT 1 FROM etat e WHERE e.ouvert=0
  OR e.lits+json_extract(?8,'$.lits')>6 OR e.chevaux+json_extract(?8,'$.chevaux')>2
  OR EXISTS(SELECT 1 FROM json_each(?8,'$.chambres') ch WHERE
    (ch.value='chambre_privee' AND e.privee>0) OR (ch.value='chambre_2' AND e.ch2>0) OR (ch.value='chambre_3' AND e.ch3>0)))
 AND (SELECT COUNT(*) FROM dossiers_recette WHERE cree >= strftime('%Y-%m-%dT%H:%M:%fZ','now','-24 hours')) < 40
 AND (SELECT COUNT(*) FROM dossiers_recette WHERE cree >= strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 minute')) < 8`;
export const VERROUILLER = `UPDATE dossiers_recette
 SET details_json=json_set(details_json,'$.stockVerrou',1)
 WHERE id=? AND paye=0 AND session_id IS NULL AND details_json IS NOT NULL
 AND COALESCE(json_extract(details_json,'$.stockLibere'),0)=0
 AND cree>=strftime('%Y-%m-%dT%H:%M:%fZ','now','-15 minutes')`;

const nomsChambres={chambre_3:'Chambre 1',chambre_2:'Chambre 2',chambre_privee:'Chambre 3'};
const dateFr=new Intl.DateTimeFormat('fr-FR',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
const suivant=jour=>new Date(Date.parse(jour+'T00:00:00Z')+86400000).toISOString().slice(0,10);
const fmt=jour=>dateFr.format(new Date(jour+'T12:00:00Z'));
function plages(nuits){
 const result=[];
 for(const n of [...new Set(nuits)].sort()){
  const dernier=result.at(-1);
  if(dernier&&suivant(dernier.fin)===n)dernier.fin=n;
  else result.push({debut:n,fin:n});
 }
 return result.map(({debut,fin})=>debut===fin?'nuit du '+fmt(debut):'nuits du '+fmt(debut)+' au '+fmt(fin)+' incluses').join(' ; ');
}
export function conflitsStock(sejour,nuits){
 const demandes=[
  ...sejour.chambres.map(unite=>({unite,demande:1,nom:nomsChambres[unite]})),
  {unite:'dortoir',demande:sejour.litsDortoir,nom:'Dortoir'},
  {unite:'paddocks',demande:sejour.chevaux,nom:'Paddock'},
 ];
 return demandes.flatMap(({unite,demande,nom})=>{
  if(!demande)return [];
  const bloquees=nuits.filter(n=>Number.isSafeInteger(n[unite])&&n[unite]<demande).map(n=>n.nuit);
  if(!bloquees.length)return [];
  const motif=unite==='dortoir'?(`${demande} ${demande===1?'lit demandé':'lits demandés'}, stock insuffisant`):
    unite==='paddocks'?(`${demande} ${demande===1?'cheval demandé':'chevaux demandés'}, places insuffisantes`):'indisponible';
  return [{code:'indisponible',unite,nuit:bloquees[0],message:nom+(unite in nomsChambres?' '+motif+' : ': ' : '+motif+'. Période concernée : ')+plages(bloquees)+'.'}];
 });
}
