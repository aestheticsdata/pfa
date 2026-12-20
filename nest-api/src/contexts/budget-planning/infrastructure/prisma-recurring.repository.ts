import { randomUUID } from "node:crypto";
import { accessibleCategory, JOINED_CATEGORY_SELECT } from "@contexts/budget-planning/domain/accessible-category";
import type {
  DayRange,
  MonthSpan,
  OwnedRecord,
  RecurringCharge,
  RecurringEdit,
  RecurringItem,
} from "@contexts/budget-planning/domain/interfaces/budgetPlanningTypes";
import { RecurringRepository } from "@contexts/budget-planning/domain/ports/recurring.repository";
import { PrismaUnitOfWork } from "@db/prisma-unit-of-work";
import { Injectable } from "@nestjs/common";

// Listed, never spread: a new column stays out of the response until asked for (PFA-257).
const RECURRING_ITEM_SELECT = {
  ID: true,
  dateFrom: true,
  dateTo: true,
  itemType: true,
  label: true,
  amount: true,
  currency: true,
  invoicefile: true,
  categoryID: true,
  category: JOINED_CATEGORY_SELECT,
} as const;

@Injectable()
export class PrismaRecurringRepository extends RecurringRepository {
  constructor(private readonly uow: PrismaUnitOfWork) {
    super();
  }

  private get db() {
    return this.uow.db;
  }

  async month(start: Date, ownerId: string): Promise<RecurringItem[]> {
    const results = await this.db.recurrings.findMany({
      where: { userID: ownerId, dateFrom: start },
      orderBy: { amount: "desc" },
      select: RECURRING_ITEM_SELECT,
    });
    // Flattened to name/colour exactly like the spendings (PFA-38).
    return results.map(({ category, amount, ...recurring }) => ({
      ...recurring,
      // The Decimal as the text it serialises to: the response is unchanged.
      amount: amount.toString(),
      ...accessibleCategory(category, ownerId),
    }));
  }

  async one(recurring: OwnedRecord): Promise<RecurringItem | null> {
    const row = await this.db.recurrings.findFirst({
      where: { ID: recurring.id, userID: recurring.ownerId },
      select: RECURRING_ITEM_SELECT,
    });
    if (!row) return null;
    const { category, amount, ...rest } = row;
    return { ...rest, amount: amount.toString(), ...accessibleCategory(category, recurring.ownerId) };
  }

  async chargesOf(start: Date, ownerId: string): Promise<RecurringCharge[]> {
    const rows = await this.db.recurrings.findMany({
      where: { userID: ownerId, dateFrom: start },
      select: { label: true, amount: true, itemType: true, currency: true, categoryID: true },
    });
    return rows.map((row) => ({
      label: row.label,
      amount: row.amount.toString(),
      itemType: row.itemType,
      currency: row.currency,
      categoryId: row.categoryID,
    }));
  }

  async total(range: DayRange, ownerId: string): Promise<number> {
    const result = await this.db.recurrings.aggregate({
      _sum: { amount: true },
      where: { userID: ownerId, dateFrom: { gte: range.from, lt: range.until } },
    });
    return Number(result._sum.amount ?? 0);
  }

  async add(charges: (RecurringCharge & MonthSpan)[], ownerId: string): Promise<void> {
    await this.db.recurrings.createMany({
      data: charges.map((charge) => ({
        ID: randomUUID(),
        userID: ownerId,
        dateFrom: charge.start,
        dateTo: charge.end,
        label: charge.label,
        amount: charge.amount,
        currency: charge.currency,
        categoryID: charge.categoryId,
        itemType: charge.itemType,
      })),
    });
  }

  async edit(recurring: OwnedRecord, edit: RecurringEdit): Promise<boolean> {
    const updated = await this.db.recurrings.updateMany({
      where: { ID: recurring.id, userID: recurring.ownerId },
      data: { label: edit.label, amount: edit.amount, categoryID: edit.categoryId },
    });
    return updated.count > 0;
  }

  async remove(recurring: OwnedRecord): Promise<boolean> {
    const deleted = await this.db.recurrings.deleteMany({ where: { ID: recurring.id, userID: recurring.ownerId } });
    return deleted.count > 0;
  }
}
