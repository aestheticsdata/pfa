import type { DemoShareMessage } from "@text/interfaces/adminTextTypes";

// The admin area (PFA-336): the recruiter demo accounts (PFA-337). Impersonal tone throughout.
const admin = {
  overline: "Admin",
  title: "Comptes de démo",
  intro: "Un lien reste valide jusqu'à la suppression de son compte. La durée de vie démarre à la première connexion.",
  generate: "Générer un lien de démo",
  stats: {
    generated: "Liens générés",
    generatedSub: (date: string) => `depuis le ${date}`,
    active: "Comptes actifs",
    activeSub: (pending: number) =>
      pending === 0
        ? "aucun lien en attente"
        : `${pending} lien${pending > 1 ? "s" : ""} pas encore utilisé${pending > 1 ? "s" : ""}`,
    nextDeletion: "Prochaine suppression",
    nextDeletionSub: (name: string, left: string) => `${name} · dans ${left}`,
    none: "—",
  },
  list: {
    title: "Liens générés",
    meta: (count: number) => `${count} lien${count > 1 ? "s" : ""} · plus récents en premier`,
    loading: "chargement…",
    empty: "aucun lien",
    emptyTitle: "Aucun lien de démo pour l'instant.",
    emptyBody: "Générer un lien pour donner à un recruteur un accès à un compte prérempli.",
    error: "Impossible de charger les comptes de démo.",
    columns: {
      label: "Libellé",
      created: "Création",
      status: "Statut",
      deletion: "Suppression auto",
      quotas: "Quotas consommés",
      actions: "Actions",
    },
    quotas: {
      images: "Images",
      creations: "Créations",
      edits: "Modif.",
      settings: "Réglages",
      none: "—",
    },
    fallbackName: (number: number, date: string) => `Démo n° ${number} — ${date}`,
    linkedin: "LinkedIn",
    pendingStart: "démarre à la 1re connexion",
    deletesOn: (date: string) => `le ${date}`,
    activity: "Activité",
    createdOn: (date: string) => `créé le ${date}`,
    pendingLine: "Valide jusqu'à la 1re utilisation",
    activeLine: (since: string) => `Actif depuis le ${since} · suppression dans`,
    endedAutoLine: (date: string) => `Supprimé automatiquement le ${date}`,
    endedManualLine: (date: string) => `Supprimé manuellement le ${date}`,
    endedManually: (date: string) => `manuellement le ${date}`,
    endedAuto: (date: string) => `auto le ${date}`,
    groups: {
      live: "En cours",
      ended: "Terminés",
      hide: "Masquer",
      show: "Afficher",
    },
    dataErased: "Données effacées",
  },
  status: {
    pending: "Pas encore utilisé",
    active: "Actif",
    expired: "Expiré",
    deleted: "Supprimé",
    pendingSub: "lien envoyé, en attente",
    activeSince: (date: string) => `depuis le ${date}`,
    expiredOn: (date: string) => `expiré le ${date}`,
    deletedOn: (date: string) => `supprimé le ${date}`,
  },
  duration: {
    days: (n: number) => `${n} j`,
    hours: (n: number) => `${n} h`,
    lessThanHour: "< 1 h",
  },
  actions: {
    copyLink: "Copier le lien",
    viewActivity: "Voir l'activité",
    edit: "Modifier",
    copy: "Copier",
    cancel: "Annuler",
    save: "Enregistrer",
    done: "Terminé",
    copyMessage: "Copier le message complet",
    copyPassword: "Copier le mot de passe",
    newPassword: "Générer un nouveau mot de passe",
    delete: "Supprimer ce compte",
  },
  deletion: {
    title: (name: string) => `Supprimer le compte de démo « ${name} » ?`,
    body: (receipts: number) =>
      `Le compte, ses dépenses, récurrences, revenus${
        receipts === 0 ? "" : receipts === 1 ? " et le ticket envoyé" : ` et les ${receipts} tickets envoyés`
      } sont effacés immédiatement. Le lien cesse de fonctionner. Action irréversible.`,
    confirm: "Supprimer le compte et les données",
  },
  toasts: {
    linkCopied: "Lien copié",
    loginCopied: "Identifiant copié",
    addressCopied: "Adresse copiée",
    passwordCopied: "Mot de passe copié",
    messageCopied: "Message copié",
    copyFailed: "Copie impossible : sélectionner le texte à la main.",
    saved: "Compte de démo mis à jour",
    linkUnavailable: "Lien indisponible pour ce compte.",
    deleted: "Compte de démo supprimé",
    deleteFailed: "La suppression a échoué. Réessayer.",
    credentialsUnavailable: "Identifiants indisponibles pour ce compte.",
    newPasswordFailed: "Le nouveau mot de passe n'a pas pu être généré. Réessayer.",
  },
  form: {
    generateTitle: "Générer un lien de démo",
    editTitle: "Modifier le compte de démo",
    private:
      "Informations privées : visibles uniquement dans l'admin, jamais dans le compte de démo. Tout est facultatif.",
    label: "Libellé",
    labelPlaceholder: "Société",
    recipientName: "Nom du destinataire",
    recipientNamePlaceholder: "Prénom Nom",
    linkedinUrl: "Profil LinkedIn",
    linkedinUrlPlaceholder: "https://www.linkedin.com/in/…",
    contactEmail: "E-mail",
    contactEmailPlaceholder: "prenom@societe.com",
    notes: "Notes",
    notesPlaceholder: "À qui le lien a été envoyé, contexte…",
    lifetime: "Durée de vie du compte",
    lifetimeHelp: "Comptée à partir de la première connexion. Modifiable ensuite.",
    presets: {
      day: "24 h",
      week: "7 jours",
      month: "30 jours",
      halfYear: "6 mois",
    },
    custom: "Autre",
    customValue: "Durée personnalisée",
    units: {
      hours: "heures",
      days: "jours",
    },
    quotasTitle: "Quotas appliqués au compte",
    quotaUnits: {
      images: "images",
      creations: "créations par type",
      edits: "modif. par élément",
      settings: "changements par réglage",
    },
    info: "Le compte est prérempli avec des données d'exemple et supprimé à la fin de sa durée de vie.",
    submit: "Générer le lien",
    errors: {
      url: "Adresse invalide : commencer par https://",
      email: "Adresse e-mail invalide",
      tooLong: (max: number) => `${max} caractères au maximum`,
      lifetime: "Entre 1 heure et 6 mois, en heures ou jours entiers",
      limit: (max: number) =>
        `Déjà ${max} comptes de démo en cours : attendre la fin de l'un d'eux avant d'en générer un autre.`,
      generic: "La génération a échoué. Réessayer.",
      saveFailed: "L'enregistrement a échoué. Réessayer.",
    },
  },
  credentials: {
    title: "Identifiants",
    link: "Lien",
    passwordMissing: "Non conservé",
    noPassword:
      "Compte créé avant que le mot de passe soit conservé : en générer un nouveau pour pouvoir le partager. Le lien continue de fonctionner.",
    renewed: "Nouveau mot de passe généré : l'ancien ne fonctionne plus.",
  },
  mailbox: {
    title: "Boîte mail",
    link: "Lien de la boîte mail",
    address: "Adresse",
    password: "Mot de passe de la boîte mail",
    none: "Pas encore de boîte mail pour ce compte.",
    request: "Obtenir une boîte mail",
    requesting: "Demande en cours…",
    failed: "La boîte mail n'a pas pu être obtenue. Réessayer plus tard.",
  },
  result: {
    ready: (name: string) => `Lien prêt pour « ${name} »`,
    validity: "Valide jusqu'à la suppression du compte",
    link: "Lien de connexion en un clic",
    credentials: "Ou identifiants à coller dans un message",
    login: "Identifiant",
    password: "Mot de passe",
    passwordAgain: "Le lien et les identifiants restent copiables depuis la liste.",
    message: ({ url, login, password, duration, mailbox }: DemoShareMessage) =>
      `Accès de démo à PFA : ${url}\nOu identifiant ${login} / mot de passe ${password}.\nLe compte est prérempli avec des données d'exemple et supprimé ${duration} après la première connexion.${
        mailbox
          ? `\n\nSa boîte mail : ${mailbox.url}\nOu adresse ${mailbox.address} / mot de passe ${mailbox.password}.`
          : ""
      }`,
  },
};

export default admin;
