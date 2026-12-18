import { adresseReponse } from './notifications-recette.mjs';
const destinataires = Object.freeze({
  confirmation: 'delivered+chambalade-confirmation@resend.dev',
  solde: 'delivered+chambalade-j30@resend.dev',
});
export function configurationRecette(value) {
  try {
    const { cle, jeton } = JSON.parse(value ?? '');
    if (/^re_[A-Za-z0-9_-]{18,100}$/.test(cle) && /^[a-f0-9]{64}$/.test(jeton)) return { cle, jeton };
  } catch {}
  return null;
}
export function autoriseRecette(recu, attendu) {
  if (!/^[a-f0-9]{64}$/.test(recu ?? '') || !/^[a-f0-9]{64}$/.test(attendu ?? '')) return false;
  let different = 0;
  for (let i = 0; i < 64; i++) different |= recu.charCodeAt(i) ^ attendu.charCodeAt(i);
  return different === 0;
}
export async function transmettreRecette(config, dossier, message, transport = (url, options) => globalThis.fetch(url, options)) {
  const destinataire = Object.hasOwn(destinataires, message.type) ? destinataires[message.type] : null;
  if (!destinataire || !/^[a-f0-9-]{36}$/.test(dossier)) throw Error('Envoi de recette invalide.');
  const r = await transport('https://api.resend.com/emails', {
    method: 'POST',
    redirect: 'manual',
    headers: {
      authorization: 'Bearer ' + config.cle,
      'content-type': 'application/json',
      'idempotency-key': 'chambalade-recette/' + dossier + '/' + message.type,
    },
    body: JSON.stringify({
      from: 'Chambalade <bonjour@reservations.chambalade.fr>',
      to: [destinataire],
      reply_to: [adresseReponse],
      subject: '[TEST] ' + message.sujet,
      text: 'Démonstration : aucun paiement réel.\n\n' + message.texte,
      ...(message.html ? { html: '<p>Démonstration : aucun paiement réel.</p>' + message.html } : {}),
    }),
  });
  const result = await r.json().catch(() => null);
  if (!r.ok || !/^[a-f0-9-]{36}$/.test(result?.id ?? '')) throw Error('RESEND_HTTP_' + r.status);
  return result.id;
}
