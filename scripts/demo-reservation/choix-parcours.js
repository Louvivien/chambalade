(() => {
  const cadre = document.querySelector('.demo-parcours');
  if (!cadre) return;
  const activites = document.querySelector('#bloc-activites');
  const journee = document.querySelector('#demo-activites-seules');
  const resultat = journee.querySelector('output');
  const choix = [...cadre.querySelectorAll('input[type="radio"]')];
  const selection = journee.querySelector('select');
  const jour = journee.querySelector('input[type="date"]');
  const nombre = journee.querySelector('input[type="number"]');
  const donnees = JSON.parse(document.querySelector('#reserver-donnees').textContent);
  const format = new Intl.NumberFormat('fr-FR', {style:'currency',currency:'EUR'});
  const dates = new Intl.DateTimeFormat('fr-FR', {dateStyle:'long',timeZone:'UTC'});
  const maintenant = new Intl.DateTimeFormat('fr-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  jour.min = [maintenant, donnees.regles.premiereNuit].sort().at(-1);
  function ouvrir() {
    const mode = choix.find(input => input.checked)?.value;
    if (mode === 'gite') {
      // Ne pas garder au devis des activités que le visiteur ne voit plus.
      for (const bouton of activites.querySelectorAll('[data-enlever-activite]')) bouton.click();
      choix.find(input => input.checked)?.focus();
    }
    document.documentElement.dataset.demoParcours = mode ?? '';
    const titre = document.querySelector('#reserver-titre');
    if (titre) titre.textContent = mode === 'activites' ? 'Réserver une activité'
      : mode === 'gite' || mode === 'les-deux' ? 'Composer mon séjour' : 'Réservation';
    activites.hidden = mode !== 'les-deux';
    journee.hidden = mode !== 'activites';
  }
  for (const input of choix) input.addEventListener('change', ouvrir);
  for (const bouton of journee.querySelectorAll('[data-activite-seule]')) {
    bouton.addEventListener('click', () => {
      selection.value = bouton.dataset.activiteSeule;
      selection.dispatchEvent(new Event('input', {bubbles:true}));
      selection.dispatchEvent(new Event('change', {bubbles:true}));
      jour.focus();
    });
  }
  journee.addEventListener('input', () => { resultat.hidden = true; });
  journee.addEventListener('change', () => {
    nombre.max = selection.selectedOptions[0]?.dataset.max || '30';
  });
  journee.addEventListener('submit', event => {
    event.preventDefault();
    const option = selection.selectedOptions[0];
    const cents = option.dataset.cents;
    const tarif = cents ? 'Estimation : '+format.format(Number(cents)*nombre.valueAsNumber/100)+'.' : (option.dataset.tarif || 'Tarif sur demande')+'.';
    resultat.textContent = option.dataset.nom + ' · '+ dates.format(new Date(jour.value+'T12:00Z'))+' · '+nombre.value+' participant(s). '+tarif+' Créneau à confirmer. Aucune réservation ni paiement.';
    resultat.hidden = false;
  });
  const raccourci = new URLSearchParams(location.search).get('parcours');
  if (raccourci === 'activites') choix.find(input => input.value === 'activites').checked = true;
  ouvrir();
})();
