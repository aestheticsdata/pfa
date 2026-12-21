/** What an action did, as the activity log gives it (PFA-339): mirrors the API's ACTIVITY_ACTION. */
export const ACTIVITY_ACTION = {
  created: "created",
  updated: "updated",
  deleted: "deleted",
  merged: "merged",
  ungrouped: "ungrouped",
  copied: "copied",
  imageUploaded: "imageUploaded",
  imageRemoved: "imageRemoved",
  quotaRefused: "quotaRefused",
  signedIn: "signedIn",
  firstSignIn: "firstSignIn",
  signInRefused: "signInRefused",
} as const;

/** What an action was done to (PFA-339): mirrors the API's ACTIVITY_SUBJECT. */
export const ACTIVITY_SUBJECT = {
  account: "account",
  spending: "spending",
  spendingGroup: "spendingGroup",
  recurring: "recurring",
  exceptional: "exceptional",
  category: "category",
  monthlyBudget: "monthlyBudget",
  receipt: "receipt",
  receiptLines: "receiptLines",
  store: "store",
  productType: "productType",
  profile: "profile",
} as const;

/**
 * A notice about a demo account: its first use, or a burst of actions; a quota it filled, or its
 * automatic deletion coming within a day (PFA-348).
 */
export const DEMO_NOTICE = {
  firstUse: "firstUse",
  activity: "activity",
  quotaFull: "quotaFull",
  deleteSoon: "deleteSoon",
} as const;

/** Where a deletion notice's summary holds the deletion date, in epoch milliseconds (PFA-348). */
export const DELETES_AT_KEY = "deletesAt";

/** How a deletion notice names its day, from where the admin reads it. */
export const DELETION_DAY = {
  today: "today",
  tomorrow: "tomorrow",
  later: "later",
} as const;

/** How the visitor got in. */
export const SIGN_IN_METHOD = {
  link: "link",
  password: "password",
} as const;

/** The badge asks for new notices this often, from every page (in-app only, no push). */
export const UNREAD_POLL_MS = 60_000;

/** The admin's demo links are asked for this often while their page is open and in front (PFA-345),
 * so a first sign-in or a quota shows without a reload. */
export const DEMO_ACCOUNTS_POLL_MS = 10_000;

/** The value keys shown as an amount. */
export const AMOUNT_KEYS: readonly string[] = ["amount", "income", "ceiling", "total"];
/** The value keys shown as a day. */
export const DAY_KEYS: readonly string[] = ["date", "month"];

/** The admin's demo screens (PFA-339). */
export const ADMIN_PATHS = {
  notifications: "/admin/notifications",
  activity: (id: string) => `/admin/accounts/${encodeURIComponent(id)}`,
} as const;
