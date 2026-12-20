// The visitor's side of a recruiter demo (PFA-337): the sign-in by link and the banner.
const demo = {
  signingIn: "Connexion au compte de démo…",
  invalidTitle: "Lien de démo invalide",
  invalidBody: "Ce lien n'existe pas ou son compte a été supprimé.",
  tooManyAttempts: "Trop de tentatives. Réessayer dans quelques minutes.",
  genericError: "La connexion a échoué. Réessayer plus tard.",
  toLogin: "Aller à la connexion",
  banner: {
    title: "Compte de démo",
    deletesOn: "— données supprimées le",
    left: (duration: string) => `${duration} restants`,
    pending: "— données d'exemple, supprimées à la fin de la démo",
  },
  // Quotas of the demo account (PFA-338): the dashboard card, the toast and the receipt notice.
  quota: {
    cardTitle: "Quotas de la démo",
    cardHint: "valables toute la démo",
    images: "Images de tickets",
    creations: "Créations",
    settings: "Réglages",
    edits: "Modifications",
    editsValue: (used: number) => `${used} élément${used > 1 ? "s" : ""} modifié${used > 1 ? "s" : ""}`,
    editsHint: (perItem: number) => `chaque élément : ${perItem} modification${perItem > 1 ? "s" : ""}`,
    items: {
      spending: "Dépenses",
      group: "Groupes",
      recurring: "Dépenses fixes",
      exceptional: "Exceptionnels",
      category: "Catégories",
      store: "Magasins",
      productType: "Types de produit",
      receiptLines: "Lignes de ticket",
      weeklyCeiling: "Plafond hebdomadaire",
      budgetAmount: "Budget du mois",
      receipt: "Images",
    },
    reached: {
      create: (item: string, used: number, max: number) =>
        `Limite de créations atteinte pour la démo (${item.toLowerCase()}) : ${used}/${max}`,
      edit: (_item: string, used: number, max: number) => `Élément déjà modifié pour la démo : ${used}/${max}`,
      setting: (item: string, used: number, max: number) =>
        `Limite de modifications atteinte pour la démo (${item.toLowerCase()}) : ${used}/${max}`,
      image: (_item: string, used: number, max: number) => `Limite d'images atteinte pour la démo : ${used}/${max}`,
    },
    rest: {
      create: "Consultation, modification et suppression restent disponibles.",
      edit: "L'élément reste consultable et peut être supprimé.",
      setting: "Le reste de l'application reste disponible.",
      image: "La dépense peut être enregistrée sans ticket.",
    },
    imageTooLarge: (megabytes: number) => `Image trop lourde pour la démo : ${megabytes} Mo maximum`,
    imageUnavailable: "Ajout d'image indisponible",
  },
};

export default demo;
