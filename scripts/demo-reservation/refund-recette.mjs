
const PI=/^pi_[A-Za-z0-9]{6,160}$/;
const CH=/^ch_[A-Za-z0-9]{6,160}$/;
const RE=/^re_[A-Za-z0-9]{6,160}$/;
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const STATUT=new Set(['succeeded','pending','requires_action','failed','canceled']);
const clefTest=k=>/^rk_test_[A-Za-z0-9]{12,200}$/.test(k??'');
const b64=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')), c=>c.charCodeAt(0));
const decoder=new TextDecoder();
const encoder=new TextEncoder();

export async function membreGestion(req,env,fetcher=fetch){
 const issuer=env.REFUND_ACCESS_ISSUER, aud=env.REFUND_ACCESS_AUD;
 const emails=(env.REFUND_ADMIN_EMAILS??'').toLowerCase().split(',').map(s=>s.trim()).filter(Boolean);
 if(!clefTest(env.STRIPE_REFUND_SANDBOX_KEY)||!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer??'')||!aud||!emails.length)return false;
 const raw=req.headers.get('Cf-Access-Jwt-Assertion')??'';
 if(raw.length>10000||!/^[-\w]+\.[-\w]+\.[-\w]+$/.test(raw))return false;
 try{
  const [a,b,c]=raw.split('.');
  const head=JSON.parse(decoder.decode(b64(a))), claim=JSON.parse(decoder.decode(b64(b)));
  const now=Math.floor(Date.now()/1000);
  if(head.alg!=='RS256'||typeof head.kid!=='string'||claim.iss!==issuer||!Array.isArray(claim.aud)||!claim.aud.includes(aud)||
    !Number.isInteger(claim.exp)||claim.exp<=now||!Number.isInteger(claim.iat)||claim.iat>now+30||
    (claim.nbf!==undefined&&(!Number.isInteger(claim.nbf)||claim.nbf>now+30))||
    claim.type!=='app'||typeof claim.email!=='string'||!emails.includes(claim.email.toLowerCase()))return false;
  const r=await fetcher(issuer+'/cdn-cgi/access/certs',{redirect:'manual',signal:AbortSignal.timeout(6000)});
  if(!r.ok)return false;
  const cert=(await r.json()).keys?.find(k=>k.kid===head.kid&&k.kty==='RSA'&&k.alg==='RS256');
  if(!cert)return false;
  const key=await crypto.subtle.importKey('jwk',cert,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
  return await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,b64(c),encoder.encode(a+'.'+b));
 }catch{return false;}
}

export function remboursementStripe(env,fetcher=fetch){
 if(!clefTest(env.STRIPE_REFUND_SANDBOX_KEY))throw Error('Stripe Sandbox non configuré');
 const appeler=async (path,options={})=>{
  const r=await fetcher('https://api.stripe.com/v1'+path,{...options,redirect:'manual',signal:AbortSignal.timeout(10000),headers:{...options.headers,authorization:'Bearer '+env.STRIPE_REFUND_SANDBOX_KEY}});
  if(!r.ok)throw Error('Réponse Stripe non confirmée');
  return r.json();
 };
 const verifier=(r,p)=>r?.object==='refund'&&RE.test(r.id)&&r.payment_intent===p.id&&r.charge===p.charge&&r.currency==='eur'&&
   Number.isSafeInteger(r.amount)&&r.amount>0&&r.amount<=p.encaisse&&STATUT.has(r.status)&&r.livemode!==true;
 const sortie=r=>({id:r.id,montant:r.amount,statut:r.status,date:r.created});
 async function lire(id,encaisse){
  if(!PI.test(id)||!Number.isSafeInteger(encaisse)||encaisse<1)throw Error('Encaissement inconnu');
  const p=await appeler('/payment_intents/'+id+'?expand%5B%5D=latest_charge');
  const c=p?.latest_charge;
  if(p?.object!=='payment_intent'||p.id!==id||p.livemode!==false||p.status!=='succeeded'||p.currency!=='eur'||p.amount_received!==encaisse||
     c?.object!=='charge'||!CH.test(c.id)||c.payment_intent!==id||c.livemode!==false||c.paid!==true||c.captured!==true||c.currency!=='eur'||c.amount_captured!==encaisse||
     !Number.isSafeInteger(c.amount_refunded)||c.amount_refunded<0||c.amount_refunded>encaisse)throw Error('Encaissement Sandbox non vérifié');
  const compte={id,charge:c.id,encaisse};
  const rows=await appeler('/refunds?'+new URLSearchParams({charge:c.id,limit:'100'}));
  if(rows?.object!=='list'||rows.has_more!==false||!Array.isArray(rows.data)||!rows.data.every(x=>verifier(x,compte)))throw Error('Historique Stripe non vérifié');
  const enCours=rows.data.filter(x=>['pending','requires_action'].includes(x.status)).reduce((sum,x)=>sum+x.amount,0);
  const reserves=rows.data.filter(x=>x.status==='succeeded').reduce((sum,x)=>sum+x.amount,0)+enCours;
  return {...compte,max:Math.max(0,encaisse-Math.max(reserves,c.amount_refunded)),historique:rows.data.map(sortie),brut:rows.data};
 }
 async function lancer(compte,{cents,action,dossier}){
  if(!UUID.test(action)||!UUID.test(dossier)||!Number.isSafeInteger(cents)||cents<1)throw Error('Confirmation invalide');
  const jeton=dossier+':'+action;
  const deja=compte.brut.find(r=>r.metadata?.chambalade_refund===jeton);
  if(deja){if(cents!==deja.amount)throw Error('Confirmation différente');return sortie(deja);}
  if(cents>compte.max)throw Error('Montant supérieur au reste remboursable');
  const body=new URLSearchParams({charge:compte.charge,amount:String(cents),'metadata[chambalade_refund]':jeton});
  const r=await appeler('/refunds',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded','idempotency-key':'chambalade-test-'+compte.charge+'-'+jeton},body:body.toString()});
  if(!verifier(r,compte)||r.amount!==cents||r.metadata?.chambalade_refund!==jeton)throw Error('Remboursement Stripe non vérifié');
  return sortie(r);
 }
 return {lire,lancer};
}

const empreinte=async (key,id,expire)=>{
 const k=await crypto.subtle.importKey('raw',encoder.encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
 return {k,message:encoder.encode('chambalade-recette:autorisation-remboursement:v1:'+id+':'+expire)};
};
const nomCookie=id=>'__Host-chambalade-remboursement-'+id;
export async function cookieDossier(key,id,now=Date.now()){
 if(!UUID.test(id))throw Error('Dossier inconnu');
 const expire=Math.floor(now/1000)+86400, {k,message}=await empreinte(key,id,expire);
 const s=new Uint8Array(await crypto.subtle.sign('HMAC',k,message));
 const hex=Array.from(s,c=>c.toString(16).padStart(2,'0')).join('');
 return nomCookie(id)+'='+expire+'.'+hex+'; Path=/; Max-Age=86400; Secure; HttpOnly; SameSite=Strict';
}
export async function peutTesterDossier(req,key,id,now=Date.now()){
 if(!UUID.test(id))return false;
 const cookies=req.headers.get('cookie')??'';
 if(cookies.length>16000)return false;
 const nom=nomCookie(id)+'=';
 const token=cookies.split(';').map(x=>x.trim()).find(x=>x.startsWith(nom))?.slice(nom.length)??'';
 if(!/^\d{10}\.[0-9a-f]{64}$/.test(token))return false;
 const [expire,hex]=token.split('.'),sec=Math.floor(now/1000);
 if(Number(expire)<=sec||Number(expire)>sec+86400)return false;
 const {k,message}=await empreinte(key,id,expire);
 return crypto.subtle.verify('HMAC',k,Uint8Array.from(hex.match(/../g),c=>parseInt(c,16)),message);
}
