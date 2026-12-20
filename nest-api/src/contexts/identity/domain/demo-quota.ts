import { DEMO_QUOTA_LIMITS } from "@config/demo-quotas";
import type {
  DemoQuotaView,
  QuotaCount,
  QuotaItem,
  QuotaRequest,
  QuotaUsage,
} from "@contexts/identity/domain/interfaces/demoQuotaTypes";

/** What a demo account does that a quota counts (PFA-338). Deleting is never counted. */
export const QUOTA_ACTION = {
  create: "create",
  edit: "edit",
  setting: "setting",
  image: "image",
} as const;

/** What it is done to. Settings and images are items too, so every quota reads the same way. */
export const QUOTA_ITEM = {
  spending: "spending",
  group: "group",
  recurring: "recurring",
  exceptional: "exceptional",
  category: "category",
  store: "store",
  productType: "productType",
  receiptLines: "receiptLines",
  weeklyCeiling: "weeklyCeiling",
  budgetAmount: "budgetAmount",
  receipt: "receipt",
} as const;

/** What the ledger answers a claim with. */
export const QUOTA_DECISION = {
  notDemo: "notDemo",
  granted: "granted",
  refused: "refused",
} as const;

/** The items a demo account can create, in the order its quota card lists them. */
export const CREATABLE_ITEMS = [
  QUOTA_ITEM.spending,
  QUOTA_ITEM.group,
  QUOTA_ITEM.recurring,
  QUOTA_ITEM.exceptional,
  QUOTA_ITEM.category,
] as const;

/** The settings whose changes are counted: opening a month's budget sets its initial amount too. */
export const QUOTA_SETTINGS = [QUOTA_ITEM.weeklyCeiling, QUOTA_ITEM.budgetAmount] as const;

/**
 * How many of these a demo account may ever have: an edit is per item (its `itemId`), everything
 * else per kind of item.
 */
export function quotaMax(usage: QuotaUsage): number {
  switch (usage.action) {
    case QUOTA_ACTION.create:
      return DEMO_QUOTA_LIMITS.creations;
    case QUOTA_ACTION.edit:
      return DEMO_QUOTA_LIMITS.editsPerItem;
    case QUOTA_ACTION.setting:
      return DEMO_QUOTA_LIMITS.settingChanges;
    case QUOTA_ACTION.image:
      return DEMO_QUOTA_LIMITS.images;
  }
}

/** A usage with the limit it is checked against. */
export const withMax = (usage: QuotaUsage): QuotaRequest => ({ ...usage, max: quotaMax(usage) });

const usedOf = (counts: QuotaCount[], usage: Omit<QuotaUsage, "itemId">): number =>
  counts
    .filter((count) => count.action === usage.action && count.item === usage.item)
    .reduce((sum, count) => sum + count.used, 0);

const meter = (counts: QuotaCount[], usage: Omit<QuotaUsage, "itemId">) => ({
  item: usage.item,
  used: usedOf(counts, usage),
  max: quotaMax({ ...usage, itemId: null }),
});

/** What a demo account has used, as its quota card and the admin's list show it. */
export function quotaView(counts: QuotaCount[]): DemoQuotaView {
  const creations = CREATABLE_ITEMS.map((item: QuotaItem) => meter(counts, { action: QUOTA_ACTION.create, item }));
  return {
    images: meter(counts, { action: QUOTA_ACTION.image, item: QUOTA_ITEM.receipt }),
    creations,
    settings: QUOTA_SETTINGS.map((item: QuotaItem) => meter(counts, { action: QUOTA_ACTION.setting, item })),
    edits: {
      used: counts.filter((count) => count.action === QUOTA_ACTION.edit).reduce((sum, count) => sum + count.used, 0),
      perItem: DEMO_QUOTA_LIMITS.editsPerItem,
    },
  };
}
