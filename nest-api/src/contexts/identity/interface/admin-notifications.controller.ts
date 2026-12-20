import { DemoActivityService } from "@contexts/identity/application/demo-activity.service";
import type { DemoNoticeView, DemoUnread } from "@contexts/identity/domain/interfaces/demoActivityTypes";
import { MarkNoticesReadDto } from "@contexts/identity/interface/dto/mark-notices-read.dto";
import { AdminGuard } from "@contexts/identity/interface/guards/admin.guard";
import { CsrfGuard } from "@contexts/identity/interface/guards/csrf.guard";
import { SessionAuthGuard } from "@contexts/identity/interface/guards/session-auth.guard";
import { Body, Controller, Get, HttpCode, HttpStatus, Post, UseGuards } from "@nestjs/common";

/**
 * The admin's notices about the demo accounts (PFA-339): in the app only, read by polling. Admin
 * only, like every `/admin/*` route.
 */
@Controller("admin/notifications")
@UseGuards(SessionAuthGuard, AdminGuard)
export class AdminNotificationsController {
  constructor(private readonly activity: DemoActivityService) {}

  /** The newest 50, newest burst first. */
  @Get()
  list(): Promise<DemoNoticeView[]> {
    return this.activity.notices();
  }

  /** The badge on the Admin link: polled from every page. */
  @Get("unread")
  unread(): Promise<DemoUnread> {
    return this.activity.unread();
  }

  @Post("read")
  @UseGuards(CsrfGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  async markRead(@Body() dto: MarkNoticesReadDto): Promise<void> {
    await this.activity.markRead(dto.ids ?? null);
  }
}
