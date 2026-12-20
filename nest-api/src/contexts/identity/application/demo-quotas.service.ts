import { QUOTA_DECISION, QUOTA_ITEM, withMax } from "@contexts/identity/domain/demo-quota";
import { DemoQuotaReached } from "@contexts/identity/domain/identity-errors";
import type { QuotaItem, QuotaUsage } from "@contexts/identity/domain/interfaces/demoQuotaTypes";
import { DemoQuotaLedger } from "@contexts/identity/domain/ports/demo-quota-ledger";
import { Injectable } from "@nestjs/common";
import { ACTIVITY_ACTION, ACTIVITY_SUBJECT, ActivityLog } from "@shared-kernel/activity-log";
import type { ActivitySubject } from "@shared-kernel/interfaces/sharedKernelTypes";

/** What the activity log calls the item a quota counts (PFA-339). */
const SUBJECT_OF: Record<QuotaItem, ActivitySubject> = {
  [QUOTA_ITEM.spending]: ACTIVITY_SUBJECT.spending,
  [QUOTA_ITEM.group]: ACTIVITY_SUBJECT.spendingGroup,
  [QUOTA_ITEM.recurring]: ACTIVITY_SUBJECT.recurring,
  [QUOTA_ITEM.exceptional]: ACTIVITY_SUBJECT.exceptional,
  [QUOTA_ITEM.category]: ACTIVITY_SUBJECT.category,
  [QUOTA_ITEM.store]: ACTIVITY_SUBJECT.store,
  [QUOTA_ITEM.productType]: ACTIVITY_SUBJECT.productType,
  [QUOTA_ITEM.receiptLines]: ACTIVITY_SUBJECT.receiptLines,
  [QUOTA_ITEM.weeklyCeiling]: ACTIVITY_SUBJECT.monthlyBudget,
  [QUOTA_ITEM.budgetAmount]: ACTIVITY_SUBJECT.monthlyBudget,
  [QUOTA_ITEM.receipt]: ACTIVITY_SUBJECT.receipt,
};

/**
 * The quotas of the recruiter demo accounts (PFA-338), claimed before an action runs and given
 * back if it fails. Every other account passes through: nothing is counted for it.
 */
@Injectable()
export class DemoQuotasService {
  constructor(
    private readonly ledger: DemoQuotaLedger,
    private readonly activity: ActivityLog,
  ) {}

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

  /**
   * Logs a refusal on the demo account (PFA-339). Called once the refused request has unwound, so
   * the entry is not rolled back with the transaction the refusal ended.
   */
  refused(userId: string, refusal: DemoQuotaReached): Promise<void> {
    const { request, used } = refusal;
    return this.activity.record({
      ownerId: userId,
      action: ACTIVITY_ACTION.quotaRefused,
      subject: SUBJECT_OF[request.item],
      label: null,
      after: { quota: request.action, item: request.item, used, max: request.max },
    });
  }
}
