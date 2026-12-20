import type { QuotaClaim, QuotaCount, QuotaDecision } from "@contexts/identity/domain/interfaces/demoQuotaTypes";

/**
 * What each demo account has used of its quotas (PFA-338). The count and the write are one step:
 * two requests at the limit never both get through.
 */
export abstract class DemoQuotaLedger {
  /**
   * Records every request of the claim, or none: an account that is not a demo account gets
   * `notDemo` and nothing is written; the first request at its limit makes it `refused`.
   */
  abstract claim(claim: QuotaClaim): Promise<QuotaDecision>;
  /** Gives back what a claim recorded, when the action it was for failed. */
  abstract release(ids: string[]): Promise<void>;
  /** What each of these accounts has used, by action and item. */
  abstract counts(userIds: string[]): Promise<Map<string, QuotaCount[]>>;
}
