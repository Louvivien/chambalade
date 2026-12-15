import { dateHeure, dureeRestante, eurosEnCentimes, nombreDeNuits } from '../../lib/admin/demandes';
import { ErreurApi } from '../../lib/admin/api';
import { actionsPossibles, type ActionDemande } from '../../lib/reservation/transitions';
import type { Statut, RepasJour } from '../../lib/reservation/types';
import { estimerAnnulation, planPaiement, type PlanPaiement } from '../../lib/reservation/paiement';
import { soldeARecevoir } from '../../lib/reservation/solde';
import { dateParis, estDateValide } from '../../lib/reservation/dates';
import type { DevisApi } from '../../lib/reserver/devis';
import { dateComplete, euros, remplir } from '../../lib/reserver/formats';
import { dessinerDevis } from '../devis';
import { el, trouver, vider } from '../dom';
import type { Montage } from './contexte';

interface Fiche {
  id: number; reference: string; statut: Statut; date_arrivee: string; date_depart: string; nb_adultes: number; nb_enfants: number; nb_chevaux: number;
  nom: string; prenom: string; email: string; telephone: string | null; message: string | null; langue: 'fr' | 'en';
  expire_at: string | null; acompte_cents: number | null; plan_paiement?: PlanPaiement | null;
  choix: { chambres?: string[]; litsDortoir?: number; diners?: RepasJour[]; dejeuners?: RepasJour[]; piqueniques?: RepasJour[] };
  devis: DevisApi;
}
interface LigneJournal { action: string; auteur: string; detail: string | null; created_at: string }

/** Résultat de la dernière action, montré après le rechargement de la fiche. */
let resultat: string | null = null;

const ligne = (libelle: string, valeur: Array<Node | string> | string) => el('div', {}, [el('dt', {}, [libelle]), el('dd', {}, Array.isArray(valeur) ? valeur : [valeur])]);

export const monter: Montage = async (zone, ctx, params) => {
  const id = Number(params.id);
  const t = ctx.text.fiche;
  const statuts = ctx.text.statuts as Record<string, string>;
  const r = await ctx.api<{ demande: Fiche; journal: LigneJournal[] }>('GET', `demandes/${id}`);
  const d = r.demande;
  trouver('titre-fiche').textContent = `${d.reference} · ${d.prenom} ${d.nom}`;
  vider(zone);

  zone.append(el('p', {}, [el('a', { href: '#demandes' }, [ctx.text.common.back])]));
  if (resultat) { zone.append(el('p', { class: 'resultat', role: 'status' }, [resultat])); ctx.annoncer(resultat); resultat = null; }

  const restant = d.expire_at ? Math.round((Date.parse(d.expire_at) - Date.now()) / 1000) : null;
  zone.append(el('p', { class: 'fiche-statut' }, [
    el('span', { class: `statut statut-${d.statut}` }, [statuts[d.statut] ?? d.statut]),
    ...(d.expire_at && (d.statut === 'en_attente' || d.statut === 'acceptee')
      ? [` ${t.deadline} : ${dateHeure(d.expire_at)}${restant !== null && restant > 0 ? ` (${remplir(ctx.text.demandes.expiresIn, { duree: dureeRestante(restant, ctx.text.demandes) })})` : ''}`] : []),
  ]));

  // — Séjour —
  const n = nombreDeNuits(d.date_arrivee, d.date_depart);
  const heberg = [...(d.choix.chambres ?? []).map(c => (t.rooms as Record<string, string>)[c] ?? c), ...((d.choix.litsDortoir ?? 0) > 0 ? [remplir(t.dormitory, { n: d.choix.litsDortoir ?? 0 })] : [])];
  const repas = [
    ...(d.choix.diners ?? []).map(r => `${dateComplete(r.date)} : dîner ×${r.personnes}`),
    ...(d.choix.dejeuners ?? []).map(r => `${dateComplete(r.date)} : déjeuner ×${r.personnes}`),
    ...(d.choix.piqueniques ?? []).map(r => `${dateComplete(r.date)} : pique-nique ×${r.personnes}`),
  ];
  zone.append(el('section', { class: 'fiche-bloc' }, [
    el('h2', {}, [t.stay]),
    el('dl', { class: 'fiche-liste' }, [
      ligne(t.arrival, dateComplete(d.date_arrivee)), ligne(t.departure, dateComplete(d.date_depart)), ligne('', remplir(t.nights, { n })),
      ligne(t.group, [remplir(ctx.text.demandes.adults, { n: d.nb_adultes }), ...(d.nb_enfants > 0 ? [`, ${remplir(ctx.text.demandes.children, { n: d.nb_enfants })}`] : []), ...(d.nb_chevaux > 0 ? [`, ${remplir(ctx.text.demandes.horses, { n: d.nb_chevaux })}`] : [])]),
      ligne(t.lodging, heberg.join(', ')),
      ligne(t.meals, repas.length ? repas.join(' · ') : t.noMeals),
    ]),
  ]));

  // — Coordonnées (texte brut : aucune donnée de cliente n’est interprétée comme du HTML) —
  zone.append(el('section', { class: 'fiche-bloc' }, [
    el('h2', {}, [t.contact]),
    el('dl', { class: 'fiche-liste' }, [
      ligne('', `${d.prenom} ${d.nom}`),
      ligne('E-mail', [el('a', { href: `mailto:${encodeURIComponent(d.email).replace(/%40/g, '@')}` }, [d.email])]),
      ...(d.telephone ? [ligne('Téléphone', [el('a', { href: `tel:${d.telephone.replace(/[^\d+]/g, '')}` }, [d.telephone])])] : []),
      ligne(t.language, (t.languages as Record<string, string>)[d.langue] ?? d.langue),
      ligne(t.message, [el('span', { class: 'message-cliente' }, [d.message ?? t.noMessage])]),
    ]),
  ]));

  // — Devis enregistré —
  const zoneDevis = el('div', { class: 'devis-recap' });
  dessinerDevis(zoneDevis, d.devis, {
    pending: t.quotePending, included: t.quoteIncluded, lines: t.lines, total: t.quoteTotal, deposit: t.deposit, depositUnknown: '',
    provisional: t.quoteProvisional, incomplete: t.quoteIncomplete, empty: '', availabilityWarning: '', updating: '', error: '',
  }, t.rooms);
  zone.append(el('section', { class: 'fiche-bloc' }, [el('h2', {}, [t.quote]), zoneDevis,
    el('p', {}, [`${t.deposit} : ${d.acompte_cents !== null ? euros(d.acompte_cents) : t.depositNone}`])]));

  if (d.plan_paiement) {
    const p = d.plan_paiement;
    zone.append(el('section', { class: 'fiche-bloc' }, [
      el('h2', {}, ['Montants acceptés']),
      el('p', {}, [`Total ${euros(p.total_cents)} · acompte ${euros(p.acompte_cents)} · solde ${euros(p.solde_cents)} au ${dateComplete(p.jour_j30)}.`]),
    ]));
    const recu = r.journal.some(l => l.action === 'acompte_recu');
    const soldeRecu = r.journal.some(l => l.action === 'solde_recu');
    const annulation = r.journal.find(l => l.action === 'annulee');
    const date = el('input', { id: 'date-estimation-annulation', type: 'date',
      value: dateParis(annulation ? new Date(annulation.created_at) : new Date()) });
    const reloue = el('input', { type: 'checkbox' });
    const estimation = el('p', { role: 'status' });
    const calculer = () => {
      if (!estDateValide(date.value)) { estimation.textContent = 'Indiquez la date réelle de l’annulation.'; return; }
      const e = estimerAnnulation(p, d.date_arrivee, date.value, { acompteRecu: recu, soldeRecu, integralementReloue: reloue.checked });
      estimation.textContent = e.statut === 'a_verifier'
        ? 'Solde déjà payé : le montant à rembourser doit être vérifié manuellement.'
        : `Estimation à vérifier : ${euros(e.montant_cents)}${e.pourcentage !== undefined ? ` (${e.pourcentage} % de l’acompte)` : ''}.`;
    };
    date.addEventListener('change', calculer); reloue.addEventListener('change', calculer);
    calculer();
    zone.append(el('section', { class: 'fiche-bloc' }, [
      el('h2', {}, ['Estimer un remboursement']),
      el('label', { class: 'champ', for: date.id }, ['Date réelle de l’annulation', date]),
      el('label', { class: 'champ' }, [reloue, 'Séjour intégralement reloué (à vérifier)']),
      estimation, el('p', {}, ['Cette estimation ne lance aucun remboursement.']),
    ]));
  }
  if (d.statut === 'confirmee' && (d.devis.echeancier || d.plan_paiement)) {
    const solde = soldeARecevoir(d.statut, d.acompte_cents, d.devis, d.plan_paiement);
    const recu = r.journal.find(l => l.action === 'solde_recu');
    const demande = r.journal.find(l => l.action === 'solde_demande');
    const suivi = el('section', { class: 'fiche-bloc' }, [el('h2', {}, ['Suivi manuel du solde'])]);
    if (!solde) suivi.append(el('p', {}, ['Montant indisponible : vérifiez le total définitif et l’acompte reçu.']));
    else {
      suivi.append(el('p', {}, [`${euros(solde.montant)} · échéance ${dateComplete(solde.jour)}`]));
      if (recu) suivi.append(el('p', {}, [`Noté reçu le ${dateHeure(recu.created_at)}.`]));
      else if (demande) suivi.append(el('p', {}, [`Demande notée envoyée le ${dateHeure(demande.created_at)}.`]));
      if (solde.montant > 0 && !recu) {
        const infos = el('p', { role: 'status' });
        suivi.append(el('p', {}, ['Ces boutons notent une action déjà faite. Ils n’envoient aucun message et ne prélèvent rien.']));
        for (const [action, label] of [['solde_demande', 'Noter la demande déjà envoyée'], ['solde_recu', 'Noter le solde déjà reçu']] as const) {
          if (action === 'solde_demande' && (demande || solde.jour > dateParis(new Date()))) continue;
          const bouton = el('button', { type: 'button', class: 'bouton-secondaire' }, [label]);
          bouton.addEventListener('click', async () => {
            bouton.disabled = true;
            try { await ctx.api('POST', `demandes/${id}/solde`, { action }); await monter(zone, ctx, params); }
            catch { infos.textContent = 'Le suivi n’a pas pu être enregistré. Rechargez la fiche avant de réessayer.'; bouton.disabled = false; }
          });
          suivi.append(bouton);
        }
        suivi.append(infos);
      }
    }
    zone.append(suivi);
  }

  // — Actions —
  const actions = actionsPossibles(d.statut);
  const zoneAction = el('div', { class: 'action-zone' });
  const boutons = el('div', { class: 'action-boutons' });
  for (const a of actions) {
    const b = el('button', { type: 'button', class: a === 'refuser' || a === 'annuler' ? 'bouton-secondaire' : 'bouton' }, [t.action[a]]);
    b.addEventListener('click', () => ouvrirFormulaire(a, b));
    boutons.append(b);
  }
  zone.append(el('section', { class: 'fiche-bloc' }, [el('h2', {}, [t.actions]), actions.length > 0 ? boutons : el('p', {}, [t.noActions]), zoneAction]));

  function ouvrirFormulaire(action: ActionDemande, declencheur: HTMLElement) {
    vider(zoneAction);
    const idTitre = `action-titre-${action}`;
    const message = el('textarea', { id: 'action-message', rows: 4, maxlength: 1000, 'aria-describedby': 'action-message-aide' });
    const acompte = el('input', { id: 'action-acompte', type: 'text', inputmode: 'decimal', autocomplete: 'off', 'aria-describedby': 'action-acompte-aide' });
    if (action === 'accepter' && d.devis.acompte_cents !== null) acompte.value = String(d.devis.acompte_cents / 100).replace('.', ',');
    const nouveauRegime = d.devis.echeancier?.pourcentage_acompte === 25;
    const total = el('input', { id: 'action-total-final', type: 'text', inputmode: 'decimal', autocomplete: 'off' });
    if (d.devis.complet && !d.devis.provisoire) total.value = String(d.devis.total_cents / 100).replace('.', ',');
    const percu = el('input', { id: 'action-acompte-recu', type: 'text', inputmode: 'decimal', autocomplete: 'off' });
    const calcul = el('p', { role: 'status' });
    const calculer = () => {
      const centimes = eurosEnCentimes(total.value);
      const plan = typeof centimes === 'number' ? planPaiement(centimes, d.date_arrivee, 25, 30) : null;
      calcul.textContent = plan ? `Acompte : ${euros(plan.acompte_cents)} · solde : ${euros(plan.solde_cents)} au ${dateComplete(plan.jour_j30)}.`
        : 'Saisissez le total final validé, taxe et options comprises. Le serveur fixe l’acompte à 25 %.';
    };
    total.addEventListener('input', calculer);
    calculer();
    const heures = el('select', { id: 'action-heures' }, Object.entries(t.extendOptions as Record<string, string>).map(([v, libelle]) => el('option', { value: v }, [libelle])));
    const erreur = el('p', { class: 'erreur', role: 'alert', hidden: true });
    const envoyer = el('button', { type: 'submit', class: 'bouton' }, [t.confirm]);
    const annuler = el('button', { type: 'button', class: 'bouton-secondaire' }, [ctx.text.common.cancel]);
    const form = el('form', { class: 'action-form', 'aria-labelledby': idTitre, novalidate: true }, [
      el('h3', { id: idTitre }, [t.action[action]]),
      el('p', {}, [t.actionHelp[action]]),
      ...(action !== 'prolonger' ? [el('div', { class: 'champ' }, [el('label', { for: 'action-message' }, [t.messageLabel]), message, el('p', { class: 'aide', id: 'action-message-aide' }, [t.messageHint])])] : []),
      ...(action === 'accepter' && nouveauRegime ? [el('label', { class: 'champ', for: total.id }, ['Total définitif convenu (€)', total]), calcul] : []),
      ...(action === 'confirmer' && d.plan_paiement ? [el('label', { class: 'champ', for: percu.id }, ['Acompte déjà reçu (€)', percu])] : []),
      ...(action === 'accepter' && !nouveauRegime ? [el('div', { class: 'champ' }, [el('label', { for: 'action-acompte' }, [t.depositLabel]), acompte, el('p', { class: 'aide pending', id: 'action-acompte-aide' }, [t.depositHint])])] : []),
      ...(action === 'prolonger' ? [el('div', { class: 'champ' }, [el('label', { for: 'action-heures' }, [t.extendLabel]), heures])] : []),
      erreur, el('div', { class: 'action-boutons' }, [envoyer, annuler]),
    ]);
    zoneAction.append(form);
    (action === 'prolonger' ? heures : message).focus();

    annuler.addEventListener('click', () => { vider(zoneAction); declencheur.focus(); });
    form.addEventListener('submit', async ev => {
      ev.preventDefault();
      erreur.hidden = true;
      const corps: Record<string, unknown> = { action };
      if (action !== 'prolonger' && message.value.trim()) corps.message = message.value.trim();
      if (action === 'prolonger') corps.heures = Number(heures.value);
      if (action === 'accepter' && nouveauRegime) {
        const c = eurosEnCentimes(total.value);
        if (typeof c !== 'number' || c < 4) { erreur.textContent = 'Saisissez le total définitif.'; erreur.hidden = false; total.focus(); return; }
        corps.total_final_cents = c;
      }
      if (action === 'confirmer' && d.plan_paiement) {
        const c = eurosEnCentimes(percu.value);
        if (c !== d.plan_paiement.acompte_cents) { erreur.textContent = 'Vérifiez le montant exact reçu.'; erreur.hidden = false; percu.focus(); return; }
        corps.acompte_recu_cents = c;
      }
      if (action === 'accepter' && !nouveauRegime) {
        const c = eurosEnCentimes(acompte.value);
        if (c === 'invalide') { erreur.textContent = t.depositInvalid; erreur.hidden = false; acompte.focus(); return; }
        if (c !== null) corps.acompte_cents = c;
      }
      envoyer.disabled = true; annuler.disabled = true; envoyer.textContent = t.working;
      try {
        const rep = await ctx.api<{ email: string | null }>('POST', `demandes/${id}/actions`, corps);
        resultat = [t.done, rep.email ? (t.email as Record<string, string>)[rep.email] : null].filter(Boolean).join(' ');
        await monter(zone, ctx, params);
      } catch (e) {
        envoyer.disabled = false; annuler.disabled = false; envoyer.textContent = t.confirm;
        erreur.textContent = e instanceof ErreurApi ? e.message : ctx.text.common.errors.server;
        erreur.hidden = false;
      }
    });
  }

  // — Historique —
  const par = (a: string) => (ctx.text.fiche.journalBy as Record<string, string>)[a] ?? a;
  zone.append(el('section', { class: 'fiche-bloc' }, [el('h2', {}, [t.journal]), el('ol', { class: 'journal' }, r.journal.map(j => el('li', {}, [
    el('time', { datetime: j.created_at }, [dateHeure(j.created_at)]), ' · ',
    el('strong', {}, [(t.journalActions as Record<string, string>)[j.action] ?? j.action]), ` (${par(j.auteur)})`,
    ...(j.detail ? [el('span', { class: 'journal-detail' }, [` : ${j.detail}`])] : []),
  ])))]));
};
