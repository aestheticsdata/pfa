import { SpendingRepository } from "@contexts/spending/domain/ports/spending.repository";
import { Spending } from "@contexts/spending/domain/spending";
import {
  currencyColumn,
  SPENDING_ITEM_TYPE,
  toDay,
  toMoney,
} from "@contexts/spending/infrastructure/spending-persistence";
import { PrismaUnitOfWork } from "@db/prisma-unit-of-work";
import { Prisma } from "@generated/prisma/client";
import { Injectable } from "@nestjs/common";

@Injectable()
export class PrismaSpendingRepository extends SpendingRepository {
  constructor(private readonly uow: PrismaUnitOfWork) {
    super();
  }

  private get db() {
    return this.uow.db;
  }

  /** Inside a unit of work, the row stays locked until the commit: it is loaded to be changed. */
  async byId(id: string, ownerId: string): Promise<Spending | null> {
    await this.uow.lock(Prisma.sql`SELECT ID FROM Spendings WHERE ID = ${id} AND userID = ${ownerId} FOR UPDATE`);
    const row = await this.db.spendings.findFirst({
      where: { ID: id, userID: ownerId },
      select: {
        date: true,
        label: true,
        amount: true,
        currency: true,
        categoryID: true,
        invoicefile: true,
        groupID: true,
      },
    });
    if (!row) return null;
    return Spending.restore({
      id,
      ownerId,
      date: toDay(row.date),
      label: row.label,
      amount: toMoney(row.amount, row.currency),
      categoryId: row.categoryID,
      receipt: row.invoicefile,
      groupId: row.groupID,
    });
  }

  async add(spending: Spending): Promise<void> {
    const state = spending.snapshot();
    await this.db.spendings.create({
      data: {
        ID: state.id,
        userID: state.ownerId,
        date: state.date.toDate(),
        label: state.label,
        amount: state.amount.toDecimalString(),
        categoryID: state.categoryId,
        currency: currencyColumn(state.amount),
        itemType: SPENDING_ITEM_TYPE,
      },
    });
  }

  async save(spending: Spending): Promise<void> {
    const state = spending.snapshot();
    await this.db.spendings.updateMany({
      where: { ID: state.id, userID: state.ownerId },
      data: { label: state.label, amount: state.amount.toDecimalString(), categoryID: state.categoryId },
    });
  }

  async remove(spending: Spending): Promise<void> {
    const { id, ownerId, groupId } = spending.snapshot();
    await this.uow.run(async () => {
      await this.db.spendings.deleteMany({ where: { ID: id, userID: ownerId } });
      // A group never outlives its last line. The group row is locked first, so two requests
      // deleting its last two lines take turns, and the second sees the first one's delete.
      if (groupId) {
        await this.uow.lock(Prisma.sql`SELECT ID FROM SpendingGroups WHERE ID = ${groupId} FOR UPDATE`);
        await this.db.spendingGroups.deleteMany({ where: { ID: groupId, userID: ownerId, spendings: { none: {} } } });
      }
    });
  }
}
