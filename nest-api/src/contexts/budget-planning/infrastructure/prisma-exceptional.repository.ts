import { randomUUID } from "node:crypto";
import { EXCEPTIONAL_ITEM_TYPE } from "@contexts/budget-planning/domain/exceptional-years";
import type {
  ClosedRange,
  ExceptionalFields,
  ExceptionalItem,
  NewExceptional,
  OwnedRecord,
} from "@contexts/budget-planning/domain/interfaces/budgetPlanningTypes";
import { ExceptionalRepository } from "@contexts/budget-planning/domain/ports/exceptional.repository";
import { PrismaService } from "@db/prisma.service";
import { Injectable } from "@nestjs/common";

// Listed, never the whole row: a new column stays out of the response until asked for (PFA-257).
const EXCEPTIONAL_ITEM_SELECT = {
  ID: true,
  date: true,
  itemType: true,
  label: true,
  description: true,
  amount: true,
  currency: true,
  categoryName: true,
  categoryColor: true,
  invoicefile: true,
} as const;

@Injectable()
export class PrismaExceptionalRepository extends ExceptionalRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async list(ownerId: string, year: ClosedRange | null): Promise<ExceptionalItem[]> {
    const rows = await this.prisma.exceptionals.findMany({
      where: { userID: ownerId, ...(year ? { date: year } : {}) },
      orderBy: { date: "desc" },
      select: EXCEPTIONAL_ITEM_SELECT,
    });
    // The Decimal as the text it serialises to: the response is unchanged.
    return rows.map((row) => ({ ...row, amount: row.amount.toString() }));
  }

  async one(exceptional: OwnedRecord): Promise<ExceptionalItem | null> {
    const row = await this.prisma.exceptionals.findFirst({
      where: { ID: exceptional.id, userID: exceptional.ownerId },
      select: EXCEPTIONAL_ITEM_SELECT,
    });
    return row ? { ...row, amount: row.amount.toString() } : null;
  }

  async dates(ownerId: string): Promise<Date[]> {
    const rows = await this.prisma.exceptionals.findMany({ where: { userID: ownerId }, select: { date: true } });
    return rows.map((row) => row.date);
  }

  async add(exceptional: NewExceptional, ownerId: string): Promise<string> {
    const ID = randomUUID();
    await this.prisma.exceptionals.create({
      data: { ID, userID: ownerId, ...exceptional, itemType: EXCEPTIONAL_ITEM_TYPE },
    });
    return ID;
  }

  async edit(exceptional: OwnedRecord, fields: ExceptionalFields): Promise<boolean> {
    const updated = await this.prisma.exceptionals.updateMany({
      where: { ID: exceptional.id, userID: exceptional.ownerId },
      data: fields,
    });
    return updated.count > 0;
  }

  async remove(exceptional: OwnedRecord): Promise<boolean> {
    const deleted = await this.prisma.exceptionals.deleteMany({
      where: { ID: exceptional.id, userID: exceptional.ownerId },
    });
    return deleted.count > 0;
  }
}
