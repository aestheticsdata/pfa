import { AdminGuard } from "@contexts/identity/interface/guards/admin.guard";
import { SessionAuthGuard } from "@contexts/identity/interface/guards/session-auth.guard";
import { DemoImagesService } from "@contexts/receipt-reading/application/demo-images.service";
import { Controller, Get, NotFoundException, Param, UseGuards } from "@nestjs/common";

/**
 * The images a demo account sent, for the admin's gallery (PFA-339). Admin only. A data URL, like
 * a spending's receipt image (`GET /spendings/upload/:id`), so the page shows it as it comes.
 */
@Controller("admin/demo-accounts")
@UseGuards(SessionAuthGuard, AdminGuard)
export class AdminDemoImagesController {
  constructor(private readonly images: DemoImagesService) {}

  @Get(":id/images/:file")
  async image(@Param("id") id: string, @Param("file") file: string): Promise<{ data: string }> {
    const image = await this.images.read(id, file);
    if (!image) throw new NotFoundException();
    return { data: `data:${image.contentType};base64,${image.data.toString("base64")}` };
  }
}
