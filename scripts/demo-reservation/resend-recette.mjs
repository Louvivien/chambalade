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
export function adresseReelleRecette(value) {
  const adresse = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return adresse.length <= 100 && /^[a-z0-9._+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(adresse) && !/\.(invalid|test|localhost)$/.test(adresse) && !/^.*@(?:example\.(?:com|net|org)|resend\.dev)$/.test(adresse) ? adresse : null;
}
export async function cleBoiteRecette(adresse, secret) {
  const encode = new TextEncoder();
  const cle = await crypto.subtle.importKey('raw', encode.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC', cle, encode.encode('chambalade-boite-recette:' + adresse))), x => x.toString(16).padStart(2, '0')).join('');
}
export async function transmettreRecette(config, dossier, message, transport = (url, options) => globalThis.fetch(url, options), envoiReel = false) {
  const destinataire = Object.hasOwn(destinataires, message.type)
    ? envoiReel ? adresseReelleRecette(config.destinatairePrive) : destinataires[message.type]
    : null;
  if (!destinataire || !/^[a-f0-9-]{36}$/.test(dossier)) throw Error('Envoi de recette invalide.');
  const r = await transport('https://api.resend.com/emails', {
    method: 'POST',
    redirect: 'manual',
    signal: AbortSignal.timeout(4500),
    headers: {
      authorization: 'Bearer ' + config.cle,
      'content-type': 'application/json',
      'idempotency-key': (envoiReel ? 'chambalade-recette-boite/' : 'chambalade-recette/') + dossier + '/' + message.type,
    },
    body: JSON.stringify({
      from: 'Chambalade <bonjour@reservations.chambalade.fr>',
      to: [destinataire],
      reply_to: [adresseReponse],
      subject: (envoiReel ? '' : '[TEST] ') + message.sujet,
      text: (envoiReel ? '' : 'Démonstration : aucun paiement réel.\n\n') + message.texte,
      ...(message.html ? { html: (envoiReel ? '' : '<p>Démonstration : aucun paiement réel.</p>') + message.html } : {}),
    }),
  });
  const result = await r.json().catch(() => null);
  if (!r.ok || !/^[a-f0-9-]{36}$/.test(result?.id ?? '')) throw Error('RESEND_HTTP_' + r.status);
  return result.id;
}
