import type { ReceiptImageFile } from "@contexts/receipt-reading/domain/interfaces/receiptReadingTypes";
import { DemoImageAccess } from "@contexts/receipt-reading/domain/ports/demo-image-access";
import { ReceiptFileStore } from "@contexts/receipt-reading/domain/ports/receipt-file-store";
import { Injectable } from "@nestjs/common";

const MIME_BY_EXT: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
};

/**
 * An image a demo account sent, for the admin to review (PFA-339). Only a file that account's log
 * names is served: no other file, of that account or any other, is reachable from here. Null once
 * the visitor replaced or removed it, or the account was deleted.
 */
@Injectable()
export class DemoImagesService {
  constructor(
    private readonly access: DemoImageAccess,
    private readonly files: ReceiptFileStore,
  ) {}

  async read(demoAccountId: string, file: string): Promise<ReceiptImageFile | null> {
    const ownerId = await this.access.ownerOf(demoAccountId, file);
    if (!ownerId) return null;
    try {
      const data = await this.files.open({ ownerId, file });
      const ext = (file.split(".").pop() ?? "").toLowerCase();
      return { data, contentType: MIME_BY_EXT[ext] ?? "application/octet-stream" };
    } catch {
      return null;
    }
  }
}
