import { nomCourt, lignesVue, messagesDisponibilite, type DevisApi, type TextesDevis } from '../lib/reserver/devis';
import { activites } from '../lib/reservation/catalogue';
import { dateParis } from '../lib/reservation/dates';
import { dateComplete, deuxPoints, euros, langue } from '../lib/reserver/formats';
import type { ErreurApi } from '../lib/reserver/messages';
import type { DemandeSejour } from '../lib/reservation/types';
import { el, vider } from './dom';

export interface TextesDevisDom extends TextesDevis {
  total: string; deposit: string; depositUnknown: string; provisional: string; incomplete: string; empty: string;
  groupLabels?: { stay: string; activities: string; activityIds?: readonly string[] };
  availabilityWarning: string; updating: string; error: string; balanceDue?: string;
}

/** Dessine un devis (celui de l’API, jamais un calcul local) dans une zone. */
export function dessinerDevis(zone: HTMLElement, devis: DevisApi, t: TextesDevisDom, nomsUnites: Record<string, string>, avertissements: string[] = []) {
  vider(zone);
  const lignes = lignesVue(devis, t, nomsUnites);
  const ajouterLignes = (groupe: typeof lignes, titre?: string) => {
    const liste = el('ul', { class: 'devis-lignes' });
    for (const l of groupe) {
      liste.append(el('li', {}, [
        el('span', {}, [l.libelle, ...(l.detail ? [el('span', { class: 'detail' }, [l.detail])] : [])]),
        el('span', { class: 'montant' }, [l.montant]),
      ]));
    }
    if (titre) zone.append(el('section', { class: 'devis-groupe' }, [el('h3', {}, [titre]), liste]));
    else zone.append(liste);
  };
  if (t.groupLabels) {
    const estActivite = (id: string) => id !== 'bagages' && (Object.hasOwn(activites, id) || t.groupLabels?.activityIds?.includes(id) === true);
    const sejour = lignes.filter((_, i) => !estActivite(devis.lignes[i].id));
    const activitesSejour = lignes.filter((_, i) => estActivite(devis.lignes[i].id));
    if (sejour.length) ajouterLignes(sejour, t.groupLabels.stay);
    if (activitesSejour.length) ajouterLignes(activitesSejour, t.groupLabels.activities);
  } else ajouterLignes(lignes);
  zone.append(el('p', { class: 'devis-total' }, [el('span', {}, [t.total]), el('span', {}, [devis.total_cents === 0 && !devis.complet ? t.pending : euros(devis.total_cents)])]));
  const acompte = devis.acompte_cents !== null ? `${t.deposit}${deuxPoints()}${euros(devis.acompte_cents)}` : t.depositUnknown;
  if (acompte) zone.append(el('p', { class: 'aide' }, [acompte]));
  if (devis.echeancier) {
    const { pourcentage_acompte: pct, solde_cents: solde, demande_manuelle_le: date } = devis.echeancier;
    const fr = langue() === 'fr';
    const texte = fr ? `${pct} % à la réservation. ${t.balanceDue ?? 'Solde demandé manuellement à J−30'} (${dateComplete(date)}).`
      : `${pct}% deposit. Balance requested manually 30 days before arrival (${dateComplete(date)}).`;
    const tardif = date < dateParis(new Date());
    zone.append(el('p', { class: 'aide' }, [tardif
      ? (fr ? 'Séjour dans moins de 30 jours : échéance de paiement à confirmer.' : 'Stay starts in less than 30 days: payment deadline to be confirmed.')
      : texte, ...(solde === null ? [] : [` ${euros(solde)}`])]));
  }
  if (devis.provisoire) zone.append(el('p', { class: 'aide alerte' }, [t.provisional]));
  if (!devis.complet) zone.append(el('p', { class: 'aide alerte' }, [t.incomplete]));
  if (avertissements.length > 0) {
    zone.append(el('div', { class: 'alerte' }, [el('p', {}, [t.availabilityWarning]), el('ul', {}, avertissements.map(m => el('li', {}, [m])))]));
  }
}

interface OptionsDevis {
  zone: HTMLElement;
  textes: TextesDevisDom;
  nomsUnites: Record<string, string>;
  /** Dit une erreur de l’API dans la langue de la page ; null si on ne sait pas la dire. */
  traduire: (erreur: ErreurApi) => string | null;
  sejour: () => DemandeSejour | null;
}

/** Devis en direct : redemandé à l’API (délai de frappe) à chaque changement du séjour. */
export function creerDevis(o: OptionsDevis) {
  let minuteur: number | undefined;
  let requete: AbortController | undefined;

  async function actualiser() {
    requete?.abort();
    const sejour = o.sejour();
    if (!sejour) { vider(o.zone); o.zone.append(el('p', { class: 'aide' }, [o.textes.empty])); return; }
    requete = new AbortController();
    o.zone.setAttribute('aria-busy', 'true');
    try {
      const reponse = await fetch('/api/devis', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sejour), signal: requete.signal });
      const corps = await reponse.json().catch(() => null) as { ok?: boolean; devis?: DevisApi; disponibilite?: { erreurs: ErreurApi[] }; erreurs?: ErreurApi[]; erreur?: ErreurApi } | null;
      if (reponse.ok && corps?.devis) {
        dessinerDevis(o.zone, corps.devis, o.textes, o.nomsUnites, messagesDisponibilite(corps.disponibilite?.erreurs ?? [], o.traduire));
      } else {
        // Séjour hors règles : on dit précisément pourquoi (message de l’API), sinon message général.
        vider(o.zone);
        const messages = [...new Set([...(corps?.erreurs ?? []), ...(corps?.erreur ? [corps.erreur] : [])].map(o.traduire).filter((m): m is string => !!m))];
        o.zone.append(el('div', { class: 'alerte' }, messages.length > 0 ? [el('ul', {}, messages.map(m => el('li', {}, [m])))] : [el('p', {}, [o.textes.error])]));
      }
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
      vider(o.zone);
      o.zone.append(el('p', { class: 'alerte' }, [o.textes.error]));
    } finally {
      o.zone.removeAttribute('aria-busy');
    }
  }

  return { planifier: () => { window.clearTimeout(minuteur); minuteur = window.setTimeout(() => void actualiser(), 350); }, actualiser };
}

export { nomCourt };
