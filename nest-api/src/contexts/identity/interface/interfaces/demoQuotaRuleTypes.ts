import type { QuotaAction, QuotaItem } from "@contexts/identity/domain/interfaces/demoQuotaTypes";

/** What one route counts against a demo account's quotas (PFA-338), declared with `@DemoQuota`. */
export interface DemoQuotaRule {
  action: QuotaAction;
  item: QuotaItem;
  /** For an edit: the route parameter naming the item edited. */
  itemParam?: string;
  /** Counted only when the body carries this field (a setting changed among several). */
  whenBodyHas?: string;
}

/** The part of a request the rules read. */
export interface QuotaRequestParts {
  params: Record<string, string | string[] | undefined>;
  body: unknown;
}
