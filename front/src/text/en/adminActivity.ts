import { ACTIVITY_ACTION, ACTIVITY_SUBJECT, DELETION_DAY, SIGN_IN_METHOD } from "@components/admin/config/demoActivity";
import { DEMO_QUOTA_ACTION } from "@components/demo/config/demoQuota";

import type frAdminActivity from "@text/fr/adminActivity";

const NOUNS: Record<string, { one: string; many: string }> = {
  [ACTIVITY_SUBJECT.spending]: { one: "spending", many: "spendings" },
  [ACTIVITY_SUBJECT.spendingGroup]: { one: "spending group", many: "spending groups" },
  [ACTIVITY_SUBJECT.recurring]: { one: "recurring expense", many: "recurring expenses" },
  [ACTIVITY_SUBJECT.exceptional]: { one: "exceptional expense", many: "exceptional expenses" },
  [ACTIVITY_SUBJECT.category]: { one: "category", many: "categories" },
  [ACTIVITY_SUBJECT.monthlyBudget]: { one: "monthly budget", many: "monthly budgets" },
  [ACTIVITY_SUBJECT.receipt]: { one: "image", many: "images" },
  [ACTIVITY_SUBJECT.receiptLines]: { one: "receipt detail", many: "receipt details" },
  [ACTIVITY_SUBJECT.store]: { one: "store", many: "stores" },
  [ACTIVITY_SUBJECT.productType]: { one: "product type", many: "product types" },
  [ACTIVITY_SUBJECT.profile]: { one: "profile", many: "profiles" },
  [ACTIVITY_SUBJECT.account]: { one: "sign-in", many: "sign-ins" },
};

const PARTICIPLES: Record<string, string> = {
  [ACTIVITY_ACTION.created]: "created",
  [ACTIVITY_ACTION.updated]: "edited",
  [ACTIVITY_ACTION.deleted]: "deleted",
  [ACTIVITY_ACTION.merged]: "merged",
  [ACTIVITY_ACTION.ungrouped]: "ungrouped",
  [ACTIVITY_ACTION.copied]: "copied",
  [ACTIVITY_ACTION.imageUploaded]: "sent",
  [ACTIVITY_ACTION.imageRemoved]: "removed",
};

const SPECIAL_TITLES: Record<string, string> = {
  [ACTIVITY_ACTION.firstSignIn]: "First sign-in",
  [ACTIVITY_ACTION.signedIn]: "Sign-in",
  [ACTIVITY_ACTION.signInRefused]: "Sign-in refused",
  [ACTIVITY_ACTION.quotaRefused]: "Demo limit reached",
  [ACTIVITY_ACTION.copied]: "Last month's recurring expenses copied",
};

const SPECIAL_COUNTS: Record<string, (n: number) => string> = {
  [ACTIVITY_ACTION.signInRefused]: (n) => `${n} sign-in${n > 1 ? "s" : ""} refused`,
  [ACTIVITY_ACTION.quotaRefused]: (n) => `${n} limit${n > 1 ? "s" : ""} reached`,
  [ACTIVITY_ACTION.copied]: (n) => `${n} cop${n > 1 ? "ies" : "y"} of the recurring expenses`,
  [ACTIVITY_ACTION.firstSignIn]: () => "first sign-in",
};

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const adminActivity: typeof frAdminActivity = {
  nav: {
    unread: (count: number) => `${count} unread notification${count > 1 ? "s" : ""}`,
    warning: "to review",
  },
  notices: {
    title: "Notifications",
    open: "Open notifications",
    unread: (count: number) => `${count} unread`,
    markAllRead: "Mark all as read",
    markAllReadShort: "Read all",
    viewActivity: "View activity",
    viewAll: "View all demo accounts",
    empty: "No notifications yet.",
    error: "Could not load the notifications.",
    loading: "loading…",
    back: "Back",
    firstUse: (name: string) => `First sign-in to demo account “${name}”`,
    used: (name: string, summary: string) => `Demo account “${name}” used: ${summary}`,
    quotaFull: (name: string, quota: string, max: number) => `Limit reached on “${name}”: ${quota} ${max}/${max}`,
    deleteSoon: (name: string, when: string) => `Demo account “${name}”: automatic deletion ${when}`,
    deletionWhen: {
      [DELETION_DAY.today]: (time: string) => `today at ${time}`,
      [DELETION_DAY.tomorrow]: (time: string) => `tomorrow at ${time}`,
      [DELETION_DAY.later]: (time: string, date: string) => `on ${date} at ${time}`,
    },
    quotas: {
      [DEMO_QUOTA_ACTION.create]: "creations",
      [DEMO_QUOTA_ACTION.edit]: "edits",
      [DEMO_QUOTA_ACTION.setting]: "settings",
      [DEMO_QUOTA_ACTION.image]: "images",
    },
    unreadAccount: "Unread notification",
    warning: "To review",
    fallbackName: (number: number) => `Demo #${number}`,
  },
  activity: {
    back: "Demo accounts",
    subtitle: {
      created: (date: string) => `link created on ${date}`,
      firstUse: (date: string) => `first used on ${date}`,
      unused: "never used",
    },
    stats: {
      deletion: "Auto deletion",
      deletionPending: "at first use",
      deletionOn: (date: string) => `on ${date}`,
      actions: "Actions",
      sessions: (n: number) => `over ${n} session${n > 1 ? "s" : ""}`,
      images: "Images",
      slotsLeft: (n: number) => (n === 0 ? "no free slot" : `${n} free slot${n > 1 ? "s" : ""}`),
      changes: "Created · edited · deleted",
      changesSub: "by the visitor",
    },
    timeline: {
      title: "Activity",
      meta: (n: number) => `${n} action${n > 1 ? "s" : ""} · oldest first`,
      emptyTitle: "No activity yet.",
      emptyBody: "The link has not been used yet. The lifetime starts at the first sign-in.",
    },
    gallery: {
      title: "Images sent",
      empty: "No image sent.",
      freeSlot: (rank: number, max: number) => `Slot ${rank}/${max} free`,
      gone: "Image removed since, or account deleted.",
      loading: "loading the image…",
      alt: (file: string) => `Image sent: ${file}`,
      open: (file: string) => `Open ${file} full size`,
      close: "Close",
    },
    loading: "loading…",
    error: "Could not load this account's activity.",
    copyLink: "Copy link",
  },
  entryTitle: (action: string, subject: string): string => {
    const special = SPECIAL_TITLES[action];
    if (special) return special;
    const noun = NOUNS[subject];
    const participle = PARTICIPLES[action];
    if (!noun || !participle) return `${action} · ${subject}`;
    return capitalize(`${noun.one} ${participle}`);
  },
  summaryPart: (count: number, action: string, subject: string): string => {
    const special = SPECIAL_COUNTS[action];
    if (special) return special(count);
    const noun = NOUNS[subject];
    const participle = PARTICIPLES[action];
    if (!noun || !participle) return `${count} × ${action}`;
    return `${count} ${count > 1 ? noun.many : noun.one} ${participle}`;
  },
  fields: {
    date: "date",
    month: "month",
    label: "label",
    amount: "amount",
    category: "category",
    description: "description",
    name: "name",
    color: "colour",
    income: "income",
    ceiling: "ceiling",
    lines: "lines",
    count: "count",
    total: "total",
    store: "store",
    address: "address",
    language: "language",
    file: "file",
    method: "access",
    attachedTo: "attached to",
    spendings: "spendings",
  },
  methods: {
    [SIGN_IN_METHOD.link]: "One-click link",
    [SIGN_IN_METHOD.password]: "Login and password",
  },
  values: {
    yes: "yes",
    no: "no",
    none: "—",
  },
};

export default adminActivity;
