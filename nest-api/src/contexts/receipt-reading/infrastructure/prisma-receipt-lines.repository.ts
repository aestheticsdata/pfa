import { randomUUID } from "node:crypto";
import type {
  OwnedSpending,
  ReceiptLine,
  ReceiptOwner,
  ResolvedReceipt,
  SizeUnit,
} from "@contexts/receipt-reading/domain/interfaces/receiptReadingTypes";
import { ReceiptLinesRepository } from "@contexts/receipt-reading/domain/ports/receipt-lines.repository";
import { SIZE_UNIT } from "@contexts/receipt-reading/domain/size-units";
import { PrismaUnitOfWork } from "@db/prisma-unit-of-work";
import { Prisma } from "@generated/prisma/client";
import { Injectable } from "@nestjs/common";

const SIZE_UNITS = new Set<string>(Object.values(SIZE_UNIT));
const isSizeUnit = (unit: string | null): unit is SizeUnit => unit !== null && SIZE_UNITS.has(unit);

@Injectable()
export class PrismaReceiptLinesRepository extends ReceiptLinesRepository {
  constructor(private readonly uow: PrismaUnitOfWork) {
    super();
  }

  private get db() {
    return this.uow.db;
  }

  /** Inside a unit of work the spending stays locked until the commit: two saves of its lines take turns. */
  async spending(target: OwnedSpending): Promise<ReceiptOwner | null> {
    await this.uow.lock(
      Prisma.sql`SELECT ID FROM Spendings WHERE ID = ${target.spendingId} AND userID = ${target.ownerId} FOR UPDATE`,
    );
    const row = await this.db.spendings.findFirst({
      where: { ID: target.spendingId, userID: target.ownerId },
      select: { invoicefile: true, store: { select: { name: true, address: true } } },
    });
    return row && { receipt: row.invoicefile, store: row.store };
  }

  async lines(spendingId: string): Promise<ReceiptLine[]> {
    const rows = await this.db.receiptLines.findMany({
      where: { spendingID: spendingId },
      orderBy: { position: "asc" },
      select: {
        label: true,
        amount: true,
        quantity: true,
        size: true,
        sizeUnit: true,
        productType: { select: { name: true } },
      },
    });
    return rows.map((row) => ({
      label: row.label,
      amount: Number(row.amount),
      quantity: Number(row.quantity),
      size: row.size === null ? null : Number(row.size),
      sizeUnit: isSizeUnit(row.sizeUnit) ? row.sizeUnit : null,
      productType: row.productType?.name ?? null,
    }));
  }

  async replace(target: OwnedSpending, receipt: ResolvedReceipt): Promise<void> {
    const { spendingId, ownerId } = target;
    await this.uow.run(async () => {
      // Saved lines settle a bulk-read proposal (PFA-223).
      await this.db.receiptProposals.deleteMany({ where: { spendingID: spendingId } });
      await this.db.receiptLines.deleteMany({ where: { spendingID: spendingId } });
      await this.db.receiptLines.createMany({
        data: receipt.lines.map((line, position) => ({
          ID: randomUUID(),
          spendingID: spendingId,
          position,
          label: line.label.trim(),
          amount: line.amount,
          quantity: line.quantity,
          size: line.size,
          sizeUnit: line.size === null ? null : line.sizeUnit,
          productTypeID: line.productTypeId,
        })),
      });
      if (receipt.storeId !== undefined) {
        await this.db.spendings.updateMany({
          where: { ID: spendingId, userID: ownerId },
          data: { storeID: receipt.storeId },
        });
      }
    });
  }
}
