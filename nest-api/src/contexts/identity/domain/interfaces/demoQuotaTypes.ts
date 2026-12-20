import type { QUOTA_ACTION, QUOTA_DECISION, QUOTA_ITEM } from "@contexts/identity/domain/demo-quota";

export type QuotaAction = (typeof QUOTA_ACTION)[keyof typeof QUOTA_ACTION];
export type QuotaItem = (typeof QUOTA_ITEM)[keyof typeof QUOTA_ITEM];

/** One thing a demo account is about to do that a quota counts (PFA-338). */
export interface QuotaUsage {
  action: QuotaAction;
  item: QuotaItem;
  /** The item edited, for an edit: each one has its own quota. Null for everything else. */
  itemId: string | null;
}

/** A usage and the most there may ever be of it. */
export interface QuotaRequest extends QuotaUsage {
  max: number;
}

/** Usages of one account, as the ledger is asked to record them together. */
export interface QuotaClaim {
  userId: string;
  requests: QuotaRequest[];
}

/**
 * What the ledger answered: `notDemo` for an account with no quota (nothing recorded), `granted`
 * with the rows to remove if the action fails, `refused` with the first quota that is used up.
 */
export type QuotaDecision =
  | { kind: typeof QUOTA_DECISION.notDemo }
  | { kind: typeof QUOTA_DECISION.granted; ids: string[] }
  | { kind: typeof QUOTA_DECISION.refused; request: QuotaRequest; used: number };

/** How many of one action on one kind of item an account has used. */
export interface QuotaCount {
  action: QuotaAction;
  item: QuotaItem;
  used: number;
}

export interface QuotaMeter {
  item: QuotaItem;
  used: number;
  max: number;
}

/** A demo account's quotas, for its own card and the admin's list. */
export interface DemoQuotaView {
  images: QuotaMeter;
  creations: QuotaMeter[];
  settings: QuotaMeter[];
  /** Items edited so far; each may be edited `perItem` times. */
  edits: { used: number; perItem: number };
}
