const common = {
  deletePopin: {
    confirmLabel: "Confirmer la suppression ?",
    cancel: "Annuler",
    delete: "Supprimer",
  },
  actions: {
    add: "Ajouter",
    cancel: "Annuler",
    confirm: "Confirmer",
    create: "Créer",
    delete: "Supprimer",
    edit: "Modifier",
    remove: (name: string) => `Retirer ${name}`,
    save: "Enregistrer",
  },
  confirmDelete: {
    description: "Cette action est irréversible.",
  },
  export: {
    label: "Exporter",
    toastTitle: "Export à venir",
    toastDescription: "Bientôt disponible.",
  },
  // Generic toast for a failed mutation that has no dedicated message (PFA-242).
  mutationFailed: "L'opération a échoué. Réessayer.",
  // The API rolled its transaction back: nothing was saved, the same action may pass now (PFA-341).
  transactionAborted: "Opération non effectuée, rien n'a été modifié. Réessayer.",
  datePicker: {
    prevWeek: "Semaine précédente",
    nextWeek: "Semaine suivante",
    prevMonth: "Mois précédent",
    nextMonth: "Mois suivant",
    placeholder: "Sélectionner une période",
    /** Accessible name of the calendar panel (PFA-322). */
    panelLabel: "Choisir une semaine",
  },
  category: {
    uncategorized: "sans catégorie",
  },
  validation: {
    /** Shared by every bounded text field — the bound comes from its DB column (COS-180). */
    tooLong: (max: number) => `${max} caractères maximum`,
    /** Every amount field — the bound is the money columns' (PFA-259). */
    amountTooLarge: "Montant trop élevé",
  },
  loading: "Chargement…",
  // Screen-reader only names (PFA-325).
  a11y: {
    closeDialog: "Fermer",
    notifications: "Notifications",
    closeNotification: "Fermer la notification",
  },
  searchPlaceholder: "Rechercher…",
  optional: "(optionnel)",
};

export default common;
