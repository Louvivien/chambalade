import { verifierEcheancesJ30 } from './solde-j30-recette.mjs';

export default {
  async scheduled({ scheduledTime, cron }, { DB_RECETTE }) {
    if (cron !== '0 8 * * *' || !Number.isSafeInteger(scheduledTime)) {
      throw new Error('Déclenchement J−30 inattendu');
    }
    const bilan = await verifierEcheancesJ30(
      DB_RECETTE, new Date(scheduledTime), undefined, true,
    );
    console.info('chambalade-j30-recette', {
      date: bilan.date, dossiersEligibles: bilan.dossiersEligibles,
    });
  },
};
