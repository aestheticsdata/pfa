import type frDemo from "@text/fr/demo";

const demo: typeof frDemo = {
  signingIn: "Signing into the demo account…",
  invalidTitle: "Invalid demo link",
  invalidBody: "This link does not exist, or its account was deleted.",
  tooManyAttempts: "Too many attempts. Try again in a few minutes.",
  genericError: "Sign-in failed. Try again later.",
  toLogin: "Go to sign-in",
  banner: {
    title: "Demo account",
    deletesOn: "— data deleted on",
    left: (duration: string) => `${duration} left`,
    pending: "— sample data, deleted at the end of the demo",
  },
  quota: {
    cardTitle: "Demo quotas",
    cardHint: "for the whole demo",
    images: "Receipt images",
    creations: "Creations",
    settings: "Settings",
    edits: "Edits",
    editsValue: (used: number) => `${used} item${used > 1 ? "s" : ""} edited`,
    editsHint: (perItem: number) => `each item: ${perItem} edit${perItem > 1 ? "s" : ""}`,
    items: {
      spending: "Spendings",
      group: "Groups",
      recurring: "Fixed expenses",
      exceptional: "Exceptionals",
      category: "Categories",
      store: "Stores",
      productType: "Product types",
      receiptLines: "Receipt lines",
      weeklyCeiling: "Weekly ceiling",
      budgetAmount: "Month's budget",
      receipt: "Images",
    },
    reached: {
      create: (item: string, used: number, max: number) =>
        `Creation limit reached for the demo (${item.toLowerCase()}): ${used}/${max}`,
      edit: (_item: string, used: number, max: number) => `Item already edited for the demo: ${used}/${max}`,
      setting: (item: string, used: number, max: number) =>
        `Change limit reached for the demo (${item.toLowerCase()}): ${used}/${max}`,
      image: (_item: string, used: number, max: number) => `Image limit reached for the demo: ${used}/${max}`,
    },
    rest: {
      create: "Browsing, editing and deleting stay available.",
      edit: "The item can still be viewed and deleted.",
      setting: "The rest of the app stays available.",
      image: "The spending can be saved without a receipt.",
    },
    imageTooLarge: (megabytes: number) => `Image too large for the demo: ${megabytes} MB at most`,
    imageUnavailable: "Image upload unavailable",
  },
};

export default demo;
