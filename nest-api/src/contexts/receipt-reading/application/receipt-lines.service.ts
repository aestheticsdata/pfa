import type {
  OwnedSpending,
  ReceiptOwner,
  ReceiptProposal,
  SavedReceipt,
} from "@contexts/receipt-reading/domain/interfaces/receiptReadingTypes";
import { ProductTypeCatalog } from "@contexts/receipt-reading/domain/ports/product-type-catalog";
import { ReceiptLinesRepository } from "@contexts/receipt-reading/domain/ports/receipt-lines.repository";
import { ReceiptTextReader } from "@contexts/receipt-reading/domain/ports/receipt-text-reader";
import { StoreDirectory } from "@contexts/receipt-reading/domain/ports/store-directory";
import { NoReceipt, SpendingNotFound } from "@contexts/receipt-reading/domain/receipt-errors";
import { parseReceiptPages, pickProposal } from "@contexts/receipt-reading/domain/receipt-text-parser";
import { Injectable } from "@nestjs/common";
import { ACTIVITY_ACTION, ACTIVITY_SUBJECT, ActivityLog } from "@shared-kernel/activity-log";
import type { ActivityValues } from "@shared-kernel/interfaces/sharedKernelTypes";
import { UnitOfWork } from "@shared-kernel/unit-of-work";

/** A receipt's lines as the demo activity log shows them (PFA-339): how many, their total, the store. */
const receiptValues = (receipt: SavedReceipt): ActivityValues => ({
  lines: receipt.lines.length,
  total: receipt.lines.reduce((sum, line) => sum + Number(line.amount), 0).toFixed(2),
  store: receipt.store?.name ?? null,
});

/**
 * The line items and store of a spending's receipt (PFA-214, PFA-218, PFA-219): proposed by the
 * OCR, saved only once the user accepted them. Every I/O goes through a port (PFA-274).
 */
@Injectable()
export class ReceiptLinesService {
  // biome-ignore lint/complexity/useMaxParams: Nest injects each port as its own constructor parameter.
  constructor(
    private readonly lines: ReceiptLinesRepository,
    private readonly reader: ReceiptTextReader,
    private readonly stores: StoreDirectory,
    private readonly productTypes: ProductTypeCatalog,
    private readonly uow: UnitOfWork,
    private readonly activity: ActivityLog,
  ) {}

  private async ownedSpending(target: OwnedSpending): Promise<ReceiptOwner> {
    const spending = await this.lines.spending(target);
    if (!spending) throw new SpendingNotFound();
    return spending;
  }

  async read(target: OwnedSpending): Promise<SavedReceipt> {
    const { store } = await this.ownedSpending(target);
    return { lines: await this.lines.lines(target.spendingId), store };
  }

  /**
   * One transaction: the product types and the store it creates, the lines and the spending's store
   * all commit together or not at all. The spending is locked from the ownership check on.
   */
  save(target: OwnedSpending, receipt: SavedReceipt): Promise<SavedReceipt> {
    return this.uow.run(() => this.saved(target, receipt));
  }

  private async saved(target: OwnedSpending, receipt: SavedReceipt): Promise<SavedReceipt> {
    const before = await this.read(target);
    const typeIds = await this.productTypes.idsFor(receipt.lines, target.ownerId);
    const storeId =
      receipt.store === undefined
        ? undefined
        : receipt.store
          ? await this.stores.resolve(receipt.store, target.ownerId)
          : null;
    await this.lines.replace(target, {
      lines: receipt.lines.map((line, i) => ({ ...line, productTypeId: typeIds[i] })),
      storeId,
    });
    const after = await this.read(target);
    await this.activity.record({
      ownerId: target.ownerId,
      action: ACTIVITY_ACTION.updated,
      subject: ACTIVITY_SUBJECT.receiptLines,
      label: null,
      before: receiptValues(before),
      after: receiptValues(after),
    });
    return after;
  }

  /** Reads the spending's receipt; nothing is stored until the user saves. */
  async propose(target: OwnedSpending): Promise<ReceiptProposal> {
    const { receipt } = await this.ownedSpending(target);
    if (!receipt) throw new NoReceipt();
    const readings = await this.reader.read({ ownerId: target.ownerId, file: receipt });
    const proposal = pickProposal(readings.map(parseReceiptPages));
    const store = await this.stores.recognise(proposal.store, target.ownerId);
    const lines = await this.productTypes.link({ lines: proposal.lines, ownerId: target.ownerId }, store);
    return { ...proposal, store, lines };
  }
}
