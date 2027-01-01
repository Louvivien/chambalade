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
  const heure = journee.querySelector('[data-activite-heure]');
  const demiJournee = journee.querySelector('[data-activite-demi-journee]');
  function afficherCreneaux() {
    for (const [champ, actif] of [[heure, selection.value === 'carriere'], [demiJournee, selection.value === 'ptv']]) {
      champ.closest('label').hidden = !actif;
      champ.required = actif;
      champ.disabled = !actif;
      if (!actif) champ.value = '';
    }
    nombre.max = selection.selectedOptions[0]?.dataset.max || '30';
  }
  journee.addEventListener('change', afficherCreneaux);
  afficherCreneaux();
  journee.addEventListener('submit', event => {
    event.preventDefault();
    const option = selection.selectedOptions[0];
    const cents = option.dataset.cents;
    const tarif = cents ? 'Estimation : '+format.format(Number(cents)*nombre.valueAsNumber/100)+'.' : (option.dataset.tarif || 'Tarif sur demande')+'.';
    let creneau = '';
    if (selection.value === 'carriere') {
      const [h,m] = heure.value.split(':').map(Number);
      creneau = ' · ' + heure.value + ' – ' + String((h+1)%24).padStart(2,'0') + ':' + String(m).padStart(2,'0');
    } else if (selection.value === 'ptv') creneau = ' · ' + (demiJournee.value === 'matin' ? 'Matin' : 'Après-midi');
    resultat.textContent = option.dataset.nom + ' · '+ dates.format(new Date(jour.value+'T12:00Z'))+creneau+' · '+nombre.value+' participant(s). '+tarif+' Créneau à confirmer. Aucune réservation ni paiement.';
    resultat.hidden = false;
  });
  const params = new URLSearchParams(location.search);
  const raccourci = params.get('parcours');
  const demandes = (params.get('activite') || '').split(',').filter(Boolean);
  const options = [...selection.options];
  const direct = demandes.length > 0 && demandes.every(id => options.some(option => option.value === id));
  if (raccourci === 'activites' || direct) choix.find(input => input.value === 'activites').checked = true;
  ouvrir();
  if (direct) {
    // Une activité choisie sur la vitrine n'a pas à être choisie une deuxième fois.
    cadre.hidden = true;
    cadre.style.setProperty('display', 'none', 'important');
    const grille = journee.querySelector('.extra-grid');
    const catalogue = grille.previousElementSibling;
    if (catalogue?.querySelector('[data-activite-seule]')) {
      catalogue.hidden = true;
      catalogue.style.setProperty('display', 'none', 'important');
    }
    const retour = document.createElement('a');
    retour.href = '?parcours=activites';
    retour.className = 'lien';
    retour.textContent = 'Voir toutes les activités';
    grille.before(retour);
    if (demandes.every(id => id === 'poney_30' || id === 'poney_60') && catalogue) {
      // La photo et les informations de l’offre restent visibles sans recommencer le choix d’activité.
      const cartes = demandes.map(id => catalogue.querySelector('[data-activite-seule="' + id + '"]')?.closest('.equestre-carte')).filter(Boolean);
      const source = cartes[0];
      if (source) {
        const resume = document.createElement('section');
        resume.setAttribute('aria-label', 'Balade à poney en famille');
        resume.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:1rem;align-items:center;margin:.9rem 0 1.2rem;max-width:660px';
        const image = source.querySelector('img')?.cloneNode(true);
        if (image) { image.style.cssText = 'display:block;width:100%;height:auto;border-radius:8px;aspect-ratio:3/2;object-fit:cover'; resume.append(image); }
        const texte = document.createElement('div');
        const titre = document.createElement('h3');
        titre.textContent = 'Balade à poney en famille';
        texte.append(titre);
        const description = source.querySelector('p')?.cloneNode(true);
        if (description) texte.append(description);
        const tarifs = document.createElement('p');
        tarifs.textContent = cartes.map(c => (c.querySelector('h3')?.textContent?.split('·').pop()?.trim() ?? '') + ' : ' + (Array.from(c.querySelectorAll('p')).pop()?.textContent ?? '')).join(' · ');
        texte.append(tarifs);
        resume.append(texte);
        grille.before(resume);
      }
    }
    if (demandes.length > 1) {
      // Pour une balade ou un poney, ne pas inventer la formule ou la durée choisie.
      for (const option of options) {
        if (option.value && !demandes.includes(option.value)) {
          option.hidden = true;
          option.disabled = true;
        }
      }
      options[0].textContent = 'Choisir une formule';
    } else {
      selection.value = demandes[0];
      selection.dispatchEvent(new Event('input', {bubbles:true}));
      selection.dispatchEvent(new Event('change', {bubbles:true}));
    }
  }
})();
