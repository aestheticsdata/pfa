import { ACTIVITY_ACTION, ACTIVITY_SUBJECT, DELETION_DAY, SIGN_IN_METHOD } from "@components/admin/config/demoActivity";
import { DEMO_QUOTA_ACTION } from "@components/demo/config/demoQuota";

import type { NounWords } from "@text/interfaces/adminTextTypes";

// The demo activity log and the admin's notices (PFA-339). Impersonal tone throughout.

const NOUNS: Record<string, NounWords> = {
  [ACTIVITY_SUBJECT.spending]: { one: "dépense", many: "dépenses", feminine: true },
  [ACTIVITY_SUBJECT.spendingGroup]: { one: "groupe de dépenses", many: "groupes de dépenses", feminine: false },
  [ACTIVITY_SUBJECT.recurring]: { one: "dépense récurrente", many: "dépenses récurrentes", feminine: true },
  [ACTIVITY_SUBJECT.exceptional]: { one: "exceptionnel", many: "exceptionnels", feminine: false },
  [ACTIVITY_SUBJECT.category]: { one: "catégorie", many: "catégories", feminine: true },
  [ACTIVITY_SUBJECT.monthlyBudget]: { one: "budget du mois", many: "budgets du mois", feminine: false },
  [ACTIVITY_SUBJECT.receipt]: { one: "image", many: "images", feminine: true },
  [ACTIVITY_SUBJECT.receiptLines]: { one: "détail de ticket", many: "détails de ticket", feminine: false },
  [ACTIVITY_SUBJECT.store]: { one: "magasin", many: "magasins", feminine: false },
  [ACTIVITY_SUBJECT.productType]: { one: "type de produit", many: "types de produit", feminine: false },
  [ACTIVITY_SUBJECT.profile]: { one: "profil", many: "profils", feminine: false },
  [ACTIVITY_SUBJECT.account]: { one: "connexion", many: "connexions", feminine: true },
};

const PARTICIPLES: Record<string, string> = {
  [ACTIVITY_ACTION.created]: "créé",
  [ACTIVITY_ACTION.updated]: "modifié",
  [ACTIVITY_ACTION.deleted]: "supprimé",
  [ACTIVITY_ACTION.merged]: "fusionné",
  [ACTIVITY_ACTION.ungrouped]: "dégroupé",
  [ACTIVITY_ACTION.copied]: "copié",
  [ACTIVITY_ACTION.imageUploaded]: "envoyé",
  [ACTIVITY_ACTION.imageRemoved]: "retiré",
};

/** Titles that are not "<noun> <participle>". */
const SPECIAL_TITLES: Record<string, string> = {
  [ACTIVITY_ACTION.firstSignIn]: "Première connexion",
  [ACTIVITY_ACTION.signedIn]: "Connexion",
  [ACTIVITY_ACTION.signInRefused]: "Connexion refusée",
  [ACTIVITY_ACTION.quotaRefused]: "Limite de la démo atteinte",
  [ACTIVITY_ACTION.copied]: "Dépenses récurrentes du mois précédent copiées",
};

/** Counted in a notice: "connexions refusées", "limites atteintes". */
const SPECIAL_COUNTS: Record<string, (n: number) => string> = {
  [ACTIVITY_ACTION.signInRefused]: (n) => `${n} connexion${n > 1 ? "s" : ""} refusée${n > 1 ? "s" : ""}`,
  [ACTIVITY_ACTION.quotaRefused]: (n) => `${n} limite${n > 1 ? "s" : ""} atteinte${n > 1 ? "s" : ""}`,
  [ACTIVITY_ACTION.copied]: (n) => `${n} copie${n > 1 ? "s" : ""} des dépenses récurrentes`,
  [ACTIVITY_ACTION.firstSignIn]: () => "première connexion",
};

const agree = (participle: string, noun: NounWords, many: boolean) =>
  `${participle}${noun.feminine ? "e" : ""}${many ? "s" : ""}`;

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const adminActivity = {
  nav: {
    unread: (count: number) => `${count} notification${count > 1 ? "s" : ""} non lue${count > 1 ? "s" : ""}`,
    warning: "à examiner",
  },
  notices: {
    title: "Notifications",
    open: "Ouvrir les notifications",
    unread: (count: number) => `${count} non lue${count > 1 ? "s" : ""}`,
    markAllRead: "Tout marquer comme lu",
    markAllReadShort: "Tout lire",
    viewActivity: "Voir l'activité",
    viewAll: "Voir tous les comptes de démo",
    empty: "Aucune notification pour l'instant.",
    error: "Impossible de charger les notifications.",
    loading: "chargement…",
    back: "Retour",
    firstUse: (name: string) => `Première connexion au compte de démo « ${name} »`,
    used: (name: string, summary: string) => `Compte de démo « ${name} » utilisé : ${summary}`,
    quotaFull: (name: string, quota: string, max: number) => `Limite atteinte sur « ${name} » : ${quota} ${max}/${max}`,
    deleteSoon: (name: string, when: string) => `Compte de démo « ${name} » : suppression automatique ${when}`,
    deletionWhen: {
      [DELETION_DAY.today]: (time: string) => `aujourd'hui à ${time}`,
      [DELETION_DAY.tomorrow]: (time: string) => `demain à ${time}`,
      [DELETION_DAY.later]: (time: string, date: string) => `le ${date} à ${time}`,
    },
    quotas: {
      [DEMO_QUOTA_ACTION.create]: "créations",
      [DEMO_QUOTA_ACTION.edit]: "modifications",
      [DEMO_QUOTA_ACTION.setting]: "réglages",
      [DEMO_QUOTA_ACTION.image]: "images",
    },
    unreadAccount: "Notification non lue",
    warning: "À examiner",
    fallbackName: (number: number) => `Démo n° ${number}`,
  },
  activity: {
    back: "Comptes de démo",
    subtitle: {
      created: (date: string) => `lien créé le ${date}`,
      firstUse: (date: string) => `utilisé pour la première fois le ${date}`,
      unused: "jamais utilisé",
    },
    stats: {
      deletion: "Suppression auto",
      deletionPending: "à la 1re utilisation",
      deletionOn: (date: string) => `le ${date}`,
      actions: "Actions",
      sessions: (n: number) => `sur ${n} session${n > 1 ? "s" : ""}`,
      images: "Images",
      slotsLeft: (n: number) =>
        n === 0 ? "aucun emplacement libre" : `${n} emplacement${n > 1 ? "s" : ""} libre${n > 1 ? "s" : ""}`,
      changes: "Créations · modif. · suppr.",
      changesSub: "par le visiteur",
    },
    timeline: {
      title: "Activité",
      meta: (n: number) => `${n} action${n > 1 ? "s" : ""} · plus anciennes en haut`,
      emptyTitle: "Pas encore d'activité.",
      emptyBody: "Le lien n'a pas encore été utilisé. La durée de vie démarre à la première connexion.",
    },
    gallery: {
      title: "Images envoyées",
      empty: "Aucune image envoyée.",
      freeSlot: (rank: number, max: number) => `Emplacement ${rank}/${max} libre`,
      gone: "Image retirée depuis, ou compte supprimé.",
      loading: "chargement de l'image…",
      alt: (file: string) => `Image envoyée : ${file}`,
      open: (file: string) => `Ouvrir ${file} en grand`,
      close: "Fermer",
    },
    loading: "chargement…",
    error: "Impossible de charger l'activité de ce compte.",
    copyLink: "Copier le lien",
  },
  /** The title of a log entry: "Dépense créée", "Première connexion". */
  entryTitle: (action: string, subject: string): string => {
    const special = SPECIAL_TITLES[action];
    if (special) return special;
    const noun = NOUNS[subject];
    const participle = PARTICIPLES[action];
    if (!noun || !participle) return `${action} · ${subject}`;
    return capitalize(`${noun.one} ${agree(participle, noun, false)}`);
  },
  /** One part of a notice's summary: "2 dépenses créées". */
  summaryPart: (count: number, action: string, subject: string): string => {
    const special = SPECIAL_COUNTS[action];
    if (special) return special(count);
    const noun = NOUNS[subject];
    const participle = PARTICIPLES[action];
    if (!noun || !participle) return `${count} × ${action}`;
    const many = count > 1;
    return `${count} ${many ? noun.many : noun.one} ${agree(participle, noun, many)}`;
  },
  fields: {
    date: "date",
    month: "mois",
    label: "libellé",
    amount: "montant",
    category: "catégorie",
    description: "description",
    name: "nom",
    color: "couleur",
    income: "revenu",
    ceiling: "plafond",
    lines: "lignes",
    count: "nombre",
    total: "total",
    store: "magasin",
    address: "adresse",
    language: "langue",
    file: "fichier",
    method: "accès",
    attachedTo: "rattachée à",
    spendings: "dépenses",
  } as Record<string, string>,
  methods: {
    [SIGN_IN_METHOD.link]: "Lien en un clic",
    [SIGN_IN_METHOD.password]: "Identifiant et mot de passe",
  } as Record<string, string>,
  values: {
    yes: "oui",
    no: "non",
    none: "—",
  },
};

export default adminActivity;
