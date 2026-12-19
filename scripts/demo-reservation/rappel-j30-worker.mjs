const origin='https://chambalade-reservation-demo.pages.dev';
export default {
 async scheduled(controller,env) {
   if(!/^[a-f0-9]{64}$/.test(env.JETON_RECETTE??''))throw Error('Secret de recette manquant');
   const r=await fetch(origin+'/recette-stripe/api/echeances-recette?mode=boites-planifiees',{
      method:'POST',redirect:'manual',headers:{origin,'x-chambalade-recette':env.JETON_RECETTE}
   });
   if(!r.ok)throw Error('J30 HTTP '+r.status);
   const {date,dossiersEligibles,acceptes,ignores,echecs}=await r.json();
   console.info({date,dossiersEligibles,acceptes,ignores,echecs});
   if(echecs)throw Error('Envoi J30 non confirmé');
 }
};
