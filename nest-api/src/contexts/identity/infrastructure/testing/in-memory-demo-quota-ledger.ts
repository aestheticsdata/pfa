import { QUOTA_DECISION } from "@contexts/identity/domain/demo-quota";
import type {
  QuotaClaim,
  QuotaCount,
  QuotaDecision,
  QuotaUsage,
} from "@contexts/identity/domain/interfaces/demoQuotaTypes";
import { DemoQuotaLedger } from "@contexts/identity/domain/ports/demo-quota-ledger";

interface LedgerRow extends QuotaUsage {
  id: string;
  userId: string;
}

/** The quota ledger in memory: `isDemo` says which accounts are flagged demo. */
export class InMemoryDemoQuotaLedger extends DemoQuotaLedger {
  readonly rows: LedgerRow[] = [];
  private next = 0;

  constructor(private readonly isDemo: (userId: string) => boolean) {
    super();
  }

  async claim({ userId, requests }: QuotaClaim): Promise<QuotaDecision> {
    if (!this.isDemo(userId)) return { kind: QUOTA_DECISION.notDemo };
    for (const request of requests) {
      const used = this.rows.filter(
        (row) =>
          row.userId === userId &&
          row.action === request.action &&
          row.item === request.item &&
          (request.itemId === null || row.itemId === request.itemId),
      ).length;
      if (used >= request.max) return { kind: QUOTA_DECISION.refused, request, used };
    }
    const added = requests.map((request) => ({
      id: `usage-${++this.next}`,
      userId,
      action: request.action,
      item: request.item,
      itemId: request.itemId,
    }));
    this.rows.push(...added);
    return { kind: QUOTA_DECISION.granted, ids: added.map((row) => row.id) };
  }

  async release(ids: string[]): Promise<void> {
    for (const id of ids) {
      const at = this.rows.findIndex((row) => row.id === id);
      if (at >= 0) this.rows.splice(at, 1);
    }
  }

  async counts(userIds: string[]): Promise<Map<string, QuotaCount[]>> {
    const byUser = new Map<string, QuotaCount[]>();
    for (const row of this.rows.filter((r) => userIds.includes(r.userId))) {
      const counts = byUser.get(row.userId) ?? [];
      const count = counts.find((c) => c.action === row.action && c.item === row.item);
      if (count) count.used += 1;
      else counts.push({ action: row.action, item: row.item, used: 1 });
      byUser.set(row.userId, counts);
    }
    return byUser;
  }
}
