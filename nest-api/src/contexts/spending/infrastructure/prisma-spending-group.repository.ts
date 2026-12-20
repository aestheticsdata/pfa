import type { GroupCandidate } from "@contexts/spending/domain/interfaces/spendingTypes";
import { SpendingGroupRepository } from "@contexts/spending/domain/ports/spending-group.repository";
import { SpendingGroup } from "@contexts/spending/domain/spending-group";
import {
  currencyColumn,
  SPENDING_ITEM_TYPE,
  toDay,
  toMoney,
} from "@contexts/spending/infrastructure/spending-persistence";
import { PrismaUnitOfWork } from "@db/prisma-unit-of-work";
import { Prisma } from "@generated/prisma/client";
import { Injectable } from "@nestjs/common";

const LINE_SELECT = {
  ID: true,
  amount: true,
  currency: true,
  categoryID: true,
  detail: true,
  invoicefile: true,
} as const;

/**
 * Groups and their lines in MySQL (PFA-273). A line is an ordinary `Spendings` row carrying
 * `groupID`, so every total, breakdown and search keeps counting it in its own category; its
 * `label` column holds the composed "<group> — <detail>" for the same readers.
 */
@Injectable()
export class PrismaSpendingGroupRepository extends SpendingGroupRepository {
  constructor(private readonly uow: PrismaUnitOfWork) {
    super();
  }

  private get db() {
    return this.uow.db;
  }

  /**
   * Inside a unit of work the group row and its lines stay locked until the commit: two edits of
   * the same group take turns, and the second one starts from what the first one saved.
   */
  async byId(id: string, ownerId: string): Promise<SpendingGroup | null> {
    await this.uow.lock(Prisma.sql`SELECT ID FROM SpendingGroups WHERE ID = ${id} AND userID = ${ownerId} FOR UPDATE`);
    await this.uow.lock(Prisma.sql`SELECT ID FROM Spendings WHERE groupID = ${id} AND userID = ${ownerId} FOR UPDATE`);
    const row = await this.db.spendingGroups.findFirst({
      where: { ID: id, userID: ownerId },
      include: { spendings: { select: LINE_SELECT } },
    });
    if (!row) return null;
    return SpendingGroup.restore({
      id,
      ownerId,
      date: toDay(row.date),
      label: row.label,
      lines: row.spendings.map((line) => ({
        id: line.ID,
        amount: toMoney(line.amount, line.currency),
        categoryId: line.categoryID,
        detail: line.detail,
        receipt: line.invoicefile,
        isNew: false,
      })),
    });
  }

  /** Locked like `byId`: two merges of the same spending cannot both take it. */
  async candidates(ids: string[], ownerId: string): Promise<GroupCandidate[]> {
    if (ids.length > 0) {
      await this.uow.lock(
        Prisma.sql`SELECT ID FROM Spendings WHERE ID IN (${Prisma.join(ids)}) AND userID = ${ownerId} FOR UPDATE`,
      );
    }
    const rows = await this.db.spendings.findMany({
      where: { userID: ownerId, ID: { in: ids } },
      select: { ...LINE_SELECT, date: true, groupID: true },
    });
    return rows.map((row) => ({
      id: row.ID,
      date: toDay(row.date),
      amount: toMoney(row.amount, row.currency),
      categoryId: row.categoryID,
      receipt: row.invoicefile,
      groupId: row.groupID,
    }));
  }

  async save(group: SpendingGroup): Promise<void> {
    const ownerId = group.ownerId;
    const lines = group.lines();
    const added = lines.filter((line) => line.isNew);
    const removed = group.removedLineIds();
    const absorbed = group.absorbedGroupIds();

    await this.uow.run(async () => {
      if (group.isNew) {
        await this.db.spendingGroups.create({
          data: { ID: group.id, userID: ownerId, date: group.date.toDate(), label: group.label },
        });
      } else {
        await this.db.spendingGroups.update({ where: { ID: group.id }, data: { label: group.label } });
      }
      if (removed.length > 0) {
        await this.db.spendings.deleteMany({ where: { userID: ownerId, ID: { in: removed } } });
      }
      for (const line of lines.filter((kept) => !kept.isNew)) {
        await this.db.spendings.update({
          where: { ID: line.id },
          data: {
            groupID: group.id,
            label: group.storedLabelOf(line),
            detail: line.detail,
            amount: line.amount.toDecimalString(),
            categoryID: line.categoryId,
            invoicefile: line.receipt,
          },
        });
      }
      if (added.length > 0) {
        await this.db.spendings.createMany({
          data: added.map((line) => ({
            ID: line.id,
            userID: ownerId,
            date: group.date.toDate(),
            itemType: SPENDING_ITEM_TYPE,
            label: group.storedLabelOf(line),
            detail: line.detail,
            amount: line.amount.toDecimalString(),
            categoryID: line.categoryId,
            currency: currencyColumn(line.amount),
            invoicefile: line.receipt,
            groupID: group.id,
          })),
        });
      }
      // Groups a merge took every line from.
      if (absorbed.length > 0) {
        await this.db.spendingGroups.deleteMany({
          where: { userID: ownerId, ID: { in: absorbed }, spendings: { none: {} } },
        });
      }
    });
  }

  async remove(group: SpendingGroup): Promise<void> {
    await this.uow.run(async () => {
      await this.db.spendings.deleteMany({ where: { userID: group.ownerId, groupID: group.id } });
      await this.db.spendingGroups.delete({ where: { ID: group.id } });
    });
  }

  async dissolve(group: SpendingGroup): Promise<void> {
    await this.uow.run(async () => {
      await this.db.spendings.updateMany({
        where: { userID: group.ownerId, groupID: group.id },
        data: { groupID: null, detail: null },
      });
      await this.db.spendingGroups.delete({ where: { ID: group.id } });
    });
  }
}
