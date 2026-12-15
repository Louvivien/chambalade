---
title: Réserver — Chambalade, gîte équestre en Chambarans
description: 'Demandez votre séjour au gîte équestre Chambalade à Roybon : choisissez vos dates, composez votre séjour avec votre cheval et obtenez un devis indicatif.'
hero:
  title: Demander votre séjour
  text: Choisissez vos dates, composez votre séjour et obtenez un devis indicatif. Amaëlle vous répond sous {heures} h. Votre demande ne devient une réservation qu’une fois acceptée.
  opening: Le gîte ouvre au printemps 2027.
noscript:
  text: Ce formulaire a besoin de JavaScript pour afficher les disponibilités et calculer votre devis. Activez-le, ou contactez-nous directement.
  contact: 'TODO(amaelle): fournir le téléphone et l’adresse e-mail de contact.'
dates:
  legend: Vos dates
  instructions: Touchez ou cliquez sur votre jour d’arrivée, puis sur votre jour de départ. Au clavier, utilisez les flèches pour vous déplacer, Entrée pour choisir.
  calendarLabel: Calendrier des disponibilités
  previousMonth: Mois précédent
  nextMonth: Mois suivant
  arrival: Arrivée
  departure: Départ
  none: Pas encore choisie
  nightsOne: '{n} nuit'
  nightsMany: '{n} nuits'
  clear: Effacer les dates
  keyAvailable: Disponible
  keyFull: Complet
  keyChosen: Votre séjour
  full: complet
  stateAvailable: disponible
  stateClosed: pas encore ouvert à la réservation
  stateUnknown: disponibilité inconnue
  stateArrival: arrivée
  stateDeparture: départ
  stateInStay: dans votre séjour
  stateDeparturePossible: départ possible
  stateDepartureImpossible: départ impossible
  selectedArrival: 'Arrivée choisie le {date}.'
  selectedStay: 'Séjour du {arrivee} au {depart}, {nuits}.'
  loading: Chargement des disponibilités…
  loadError: Les disponibilités ne se sont pas chargées, vous ne pouvez donc pas choisir vos dates pour le moment.
  loadErrorDev: 'Développement local : l’API de réservation doit tourner. Lancez npm run api:dev et ouvrez http://localhost:8788/reserver/ (voir docs/api.md).'
  retry: Réessayer
  pickDeparture: Choisissez maintenant votre jour de départ.
  tooEarly: Cette date n’est pas encore ouverte aux séjours.
  weekdays: [lun., mar., mer., jeu., ven., sam., dim.]
group:
  legend: Qui séjourne ?
  adults: Adultes
  children: Enfants
  childrenHint: 'TODO(amaelle): préciser si les enfants sont accueillis et à quel tarif.'
  horses: Chevaux
  horsesHint: "{tarif} par cheval et par nuit, foin compris. Chambalade confirme la place. Si votre cheval est un mâle non castré, contactez Chambalade avant de réserver."
lodging:
  legend: Votre hébergement
  intro: Choisissez une ou plusieurs chambres, des lits en dortoir, ou les deux.
  rooms:
    chambre_privee: Chambre 3, lit double, salle de bain et WC privatifs
    chambre_2: Chambre 2, un lit double, sanitaires partagés
    chambre_3: Chambre 1, un lit double, sanitaires partagés
  dormitory: Lits en dortoir (6 lits simples, sanitaires partagés)
  dormitoryCount: Nombre de lits
  breakfast: Le petit-déjeuner et le linge de lit sont compris.
meals:
  legend: Vos repas
  intro: Indiquez le nombre de portions pour chaque repas, à la date souhaitée. Signalez vos allergies dans le message.
  dinner: Dîner du {date}
  lunch: Déjeuner sur place du {date}
  noDates: Choisissez d’abord vos dates pour sélectionner vos repas.
contact:
  legend: Vos coordonnées
  lastName: Nom
  firstName: Prénom
  email: Adresse e-mail
  phone: Téléphone (facultatif)
  message: Un mot sur votre séjour (facultatif)
  messageHint: Votre cheval, vos habitudes, vos questions.
  consent: J’accepte que Chambalade utilise ces informations pour répondre à ma demande de séjour.
  consentPrivacy: 'Vos informations ne servent qu’à traiter votre demande. Voir la [politique de confidentialité](/confidentialite/) et les [conditions de réservation](/conditions-de-reservation/).'
  antiRobot: Vérification anti-robot
quote:
  title: Votre devis indicatif
  mention: Devis indicatif, confirmé par Chambalade à l’acceptation.
  provisional: 'Les tarifs sont en cours de validation : ce devis peut encore changer.'
  incomplete: Certaines lignes restent à confirmer par Chambalade ; le total ne les compte pas encore.
  empty: Choisissez vos dates et votre hébergement pour voir le devis.
  pending: à confirmer
  included: compris
  total: Total indicatif
  deposit: Acompte
  depositUnknown: Le montant de l’acompte vous sera précisé à l’acceptation de votre demande.
  availabilityWarning: 'Attention, ces dates ne sont pas toutes disponibles :'
  updating: Mise à jour du devis…
  error: Le devis n’a pas pu être calculé. Vérifiez votre séjour ou réessayez.
  lines:
    chambre_privee: Chambre avec salle de bain privée
    chambre_partagee: Chambre, sanitaires partagés
    dortoir: Lits en dortoir
    draps_dortoir: Draps (dortoir)
    petit_dejeuner: Petit-déjeuner
    dejeuner: Déjeuners et pique-niques
    diner: Dîners
    cheval: Cheval en paddock, foin compris
    forfait_cavalier: Forfait cavalier
    taxe_sejour: Taxe de séjour
submit:
  label: Envoyer ma demande de réservation
  sending: Envoi en cours…
  summaryTitle: Votre demande n’est pas partie
  missingKey: La vérification anti-robot n’est pas disponible pour le moment. Réessayez plus tard ou contactez-nous.
errors:
  fields:
    nom: Le nom
    prenom: Le prénom
    email: L’adresse e-mail
  required: '{champ} est à renseigner.'
  email: Cette adresse e-mail ne semble pas valide.
  noDates: Choisissez vos dates d’arrivée et de départ.
  noLodging: Choisissez au moins une chambre ou un lit en dortoir.
  consent: Le consentement est nécessaire pour envoyer la demande.
  antiRobot: Cochez la vérification anti-robot.
  network: La connexion a échoué. Vérifiez votre réseau et réessayez ; rien n’a été envoyé.
  server: Une erreur est survenue de notre côté. Votre demande n’a pas été enregistrée, réessayez dans un instant.
  rateLimit: Vous avez envoyé trop de demandes. Réessayez dans {minutes} minutes.
confirmation:
  title: Votre demande est envoyée
  reference: Votre référence
  next: Amaëlle vous répond sous {heures} h à l’adresse e-mail indiquée. Vos dates sont retenues jusqu’à sa réponse.
  notBooking: Ce n’est pas encore une réservation. Elle est confirmée quand votre demande est acceptée et l’acompte reçu par virement.
  recap: Récapitulatif
  again: Faire une autre demande
---

<!-- TODO(amaelle): valider les textes proposés de la page Réserver. -->
<!-- TODO(amaelle): confirmer que la réponse sous 48 h et le blocage provisoire des dates conviennent. -->
