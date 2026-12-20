import { QUOTA_DECISION, withMax } from "@contexts/identity/domain/demo-quota";
import { DemoQuotaReached } from "@contexts/identity/domain/identity-errors";
import type { QuotaUsage } from "@contexts/identity/domain/interfaces/demoQuotaTypes";
import { DemoQuotaLedger } from "@contexts/identity/domain/ports/demo-quota-ledger";
import { Injectable } from "@nestjs/common";

/**
 * The quotas of the recruiter demo accounts (PFA-338), claimed before an action runs and given
 * back if it fails. Every other account passes through: nothing is counted for it.
 */
@Injectable()
export class DemoQuotasService {
  constructor(private readonly ledger: DemoQuotaLedger) {}

  /**
   * Claims these usages together, or throws `DemoQuotaReached` and claims none. Answers the
   * claimed rows to `release` if the action fails, or null for an account with no quota.
   */
  async claim(userId: string, usages: QuotaUsage[]): Promise<string[] | null> {
    if (!usages.length) return [];
    const decision = await this.ledger.claim({ userId, requests: usages.map(withMax) });
    switch (decision.kind) {
      case QUOTA_DECISION.notDemo:
        return null;
      case QUOTA_DECISION.refused:
        throw new DemoQuotaReached(decision.request, decision.used);
      case QUOTA_DECISION.granted:
        return decision.ids;
    }
  }

  release(ids: string[]): Promise<void> {
    return this.ledger.release(ids);
  }
}
