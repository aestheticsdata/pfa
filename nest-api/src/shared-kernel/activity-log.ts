import type { ActivityEntry } from "@shared-kernel/interfaces/sharedKernelTypes";

export const ACTIVITY_ACTION = {
  created: "created",
  updated: "updated",
  deleted: "deleted",
  /** Spendings gathered into a group, a group's lines let go, last month's charges copied. */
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
 * Where a use case reports what a user did (PFA-339): a driven port. Only a recruiter demo
 * account's actions are kept, for the admin to review; for every other account this does nothing.
 * Called after the write, so a refused or failed action is never logged as done. Sample data is
 * written by the demo seeder straight to the tables and never comes through here.
 */
export abstract class ActivityLog {
  abstract record(entry: ActivityEntry): Promise<void>;
}
