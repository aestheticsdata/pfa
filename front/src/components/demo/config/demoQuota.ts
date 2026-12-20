// The demo accounts' quotas (PFA-338), as the API names them (nest-api `demo-quota.ts`).

export const DEMO_QUOTA_ACTION = {
  create: "create",
  edit: "edit",
  setting: "setting",
  image: "image",
} as const;

export const DEMO_QUOTA_ITEM = {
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

/** The `code` of a refused request's body. */
export const DEMO_QUOTA_CODE = {
  reached: "DEMO_QUOTA_REACHED",
  imageTooLarge: "DEMO_IMAGE_TOO_LARGE",
} as const;
