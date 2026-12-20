import { QUOTA_ACTION, QUOTA_ITEM } from "@contexts/identity/domain/demo-quota";
import { DemoQuota } from "@contexts/identity/interface/decorators/demo-quota.decorator";
import { GetUserId } from "@contexts/identity/interface/decorators/get-user.decorator";
import { CsrfGuard } from "@contexts/identity/interface/guards/csrf.guard";
import { SessionAuthGuard } from "@contexts/identity/interface/guards/session-auth.guard";
import { ReceiptLinesService } from "@contexts/receipt-reading/application/receipt-lines.service";
import { SaveReceiptLinesDto } from "@contexts/receipt-reading/interface/dto/save-receipt-lines.dto";
import { Body, Controller, Get, Param, Post, Put, UseGuards } from "@nestjs/common";

@Controller("spendings/:id/lines")
@UseGuards(SessionAuthGuard, CsrfGuard)
export class ReceiptLinesController {
  constructor(private readonly receiptLines: ReceiptLinesService) {}

  @Get()
  async read(@Param("id") id: string, @GetUserId() userID: string) {
    return this.receiptLines.read({ spendingId: id, ownerId: userID });
  }

  @Put()
  @DemoQuota({ action: QUOTA_ACTION.edit, item: QUOTA_ITEM.receiptLines, itemParam: "id" })
  async save(@Param("id") id: string, @Body() dto: SaveReceiptLinesDto, @GetUserId() userID: string) {
    return this.receiptLines.save({ spendingId: id, ownerId: userID }, { lines: dto.lines, store: dto.store });
  }

  /** Runs the OCR on the spending's receipt and answers with the proposed lines. */
  @Post("ocr")
  async propose(@Param("id") id: string, @GetUserId() userID: string) {
    return this.receiptLines.propose({ spendingId: id, ownerId: userID });
  }
}
