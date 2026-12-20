import type frCommon from "@text/fr/common";

const common: typeof frCommon = {
  deletePopin: {
    confirmLabel: "Confirm deletion?",
    cancel: "Cancel",
    delete: "Delete",
  },
  actions: {
    add: "Add",
    cancel: "Cancel",
    confirm: "Confirm",
    create: "Create",
    delete: "Delete",
    edit: "Edit",
    remove: (name: string) => `Remove ${name}`,
    save: "Save",
  },
  confirmDelete: {
    description: "This action cannot be undone.",
  },
  export: {
    label: "Export",
    toastTitle: "Export coming soon",
    toastDescription: "Available soon.",
  },
  mutationFailed: "The action failed. Try again.",
  transactionAborted: "Operation not completed, nothing was changed. Try again.",
  datePicker: {
    prevWeek: "Previous week",
    nextWeek: "Next week",
    prevMonth: "Previous month",
    nextMonth: "Next month",
    placeholder: "Select a period",
    /** Accessible name of the calendar panel (PFA-322). */
    panelLabel: "Choose a week",
  },
  category: {
    uncategorized: "uncategorized",
  },
  validation: {
    tooLong: (max: number) => `${max} characters max`,
    /** Every amount field — the bound is the money columns' (PFA-259). */
    amountTooLarge: "Amount too large",
  },
  loading: "Loading…",
  // Screen-reader only names (PFA-325).
  a11y: {
    closeDialog: "Close",
    notifications: "Notifications",
    closeNotification: "Close notification",
  },
  searchPlaceholder: "Search…",
  optional: "(optional)",
};

export default common;
