import { randomUUID } from "node:crypto";
import { QUOTA_DECISION } from "@contexts/identity/domain/demo-quota";
import type {
  QuotaAction,
  QuotaClaim,
  QuotaCount,
  QuotaDecision,
  QuotaItem,
} from "@contexts/identity/domain/interfaces/demoQuotaTypes";
import { DemoQuotaLedger } from "@contexts/identity/domain/ports/demo-quota-ledger";
import { PrismaUnitOfWork } from "@db/prisma-unit-of-work";
import { Injectable } from "@nestjs/common";

/**
 * `DemoQuotaUsage`, one row per usage. A claim locks the account's `Users` row first: every claim
 * of one account waits for the one before, so a count is never stale when its rows are written.
 * The same lock reads the demo flag, so a normal account is never written to.
 *
 * A claim is a unit of work (PFA-341): on its own from the interceptor, or joined to the one already
 * open (a category born in a spending's save, whose use case holds that same `Users` lock already),
 * so a rolled-back use case takes its claim back with it.
 */
@Injectable()
export class PrismaDemoQuotaLedger extends DemoQuotaLedger {
  constructor(private readonly uow: PrismaUnitOfWork) {
    super();
  }

  claim({ userId, requests }: QuotaClaim): Promise<QuotaDecision> {
    return this.uow.run(async () => {
      const tx = this.uow.db;
      const [account] = await tx.$queryRaw<{ isDemo: number | boolean }[]>`
        SELECT isDemo FROM Users WHERE ID = ${userId} FOR UPDATE`;
      if (!account?.isDemo) return { kind: QUOTA_DECISION.notDemo };

      for (const request of requests) {
        const used = await tx.demoQuotaUsage.count({
          where: {
            userID: userId,
            action: request.action,
            item: request.item,
            ...(request.itemId === null ? {} : { itemID: request.itemId }),
          },
        });
        if (used >= request.max) return { kind: QUOTA_DECISION.refused, request, used };
      }

      const rows = requests.map((request) => ({
        ID: randomUUID(),
        userID: userId,
        action: request.action,
        item: request.item,
        itemID: request.itemId,
      }));
      await tx.demoQuotaUsage.createMany({ data: rows });
      return { kind: QUOTA_DECISION.granted, ids: rows.map((row) => row.ID) };
    });
  }

  async release(ids: string[]): Promise<void> {
    if (ids.length) await this.uow.db.demoQuotaUsage.deleteMany({ where: { ID: { in: ids } } });
  }

  async counts(userIds: string[]): Promise<Map<string, QuotaCount[]>> {
    const byUser = new Map<string, QuotaCount[]>();
    if (!userIds.length) return byUser;
    const groups = await this.uow.db.demoQuotaUsage.groupBy({
      by: ["userID", "action", "item"],
      where: { userID: { in: userIds } },
      _count: { _all: true },
    });
    for (const group of groups) {
      const count = { action: group.action as QuotaAction, item: group.item as QuotaItem, used: group._count._all };
      byUser.set(group.userID, [...(byUser.get(group.userID) ?? []), count]);
    }
    return byUser;
  }
}
