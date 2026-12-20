import { AdminGuard } from "@contexts/identity/interface/guards/admin.guard";
import { SessionAuthGuard } from "@contexts/identity/interface/guards/session-auth.guard";
import { Controller, Get, UseGuards } from "@nestjs/common";

/**
 * The admin area's API (PFA-335). Every route here sits behind `AdminGuard`; the recruiter demo
 * links (PFA-337→340) land here. For now, one route the front and the tests can knock on.
 */
@Controller("admin")
@UseGuards(SessionAuthGuard, AdminGuard)
export class AdminController {
  @Get("ping")
  ping(): { ok: boolean } {
    return { ok: true };
  }
}
