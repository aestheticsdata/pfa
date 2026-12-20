import { DemoAccountsService } from "@contexts/identity/application/demo-accounts.service";
import { DemoActivityService } from "@contexts/identity/application/demo-activity.service";
import type {
  DemoAccountListing,
  DemoAccountView,
  DemoCredentials,
} from "@contexts/identity/domain/interfaces/demoAccountTypes";
import type { DemoActivityView } from "@contexts/identity/domain/interfaces/demoActivityTypes";
import { DemoAccountFieldsDto } from "@contexts/identity/interface/dto/demo-account-fields.dto";
import { AdminGuard } from "@contexts/identity/interface/guards/admin.guard";
import { CsrfGuard } from "@contexts/identity/interface/guards/csrf.guard";
import { SessionAuthGuard } from "@contexts/identity/interface/guards/session-auth.guard";
import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, UseGuards } from "@nestjs/common";
import { InjectPinoLogger, PinoLogger } from "nestjs-pino";

/**
 * Where a demo link points: the front's `/demo/<token>` page. A path, not a URL: the admin's
 * browser puts its own origin in front, so the link is always on the domain PFA is served from.
 */
const demoPath = (token: string): string => `/demo/${encodeURIComponent(token)}`;

/**
 * The admin's recruiter demo accounts (PFA-337): generate one, list them, edit the recipient info
 * and the lifetime, copy a link again, delete one (PFA-340). Admin only, like every `/admin/*` route.
 */
@Controller("admin/demo-accounts")
@UseGuards(SessionAuthGuard, AdminGuard)
export class AdminDemoAccountsController {
  constructor(
    private readonly demos: DemoAccountsService,
    private readonly activity: DemoActivityService,
    @InjectPinoLogger(AdminDemoAccountsController.name) private readonly logger: PinoLogger,
  ) {}

  @Get()
  list(): Promise<DemoAccountListing[]> {
    return this.demos.list();
  }

  /** The password and the link are never kept in clear, nor logged. */
  @Post()
  @UseGuards(CsrfGuard)
  @HttpCode(HttpStatus.CREATED)
  async generate(
    @Body() dto: DemoAccountFieldsDto,
  ): Promise<{ account: DemoAccountView; path: string; login: string; password: string }> {
    const { account, token, login, password } = await this.demos.generate(dto);
    this.logger.info(
      { "event.category": "iam", "event.action": "demo-account-created", "user.name": login },
      "demo account created",
    );
    return { account, path: demoPath(token), login, password };
  }

  @Patch(":id")
  @UseGuards(CsrfGuard)
  @HttpCode(HttpStatus.OK)
  update(@Param("id") id: string, @Body() dto: DemoAccountFieldsDto): Promise<DemoAccountView> {
    return this.demos.update(id, dto);
  }

  /** The account and all its data, at any time; the row stays in the list as deleted. */
  @Delete(":id")
  @UseGuards(CsrfGuard)
  @HttpCode(HttpStatus.OK)
  async remove(@Param("id") id: string): Promise<DemoAccountView> {
    const account = await this.demos.remove(id);
    this.logger.info(
      { "event.category": "iam", "event.action": "demo-account-deleted", "demo.id": id },
      "demo account deleted",
    );
    return account;
  }

  @Get(":id/link")
  async link(@Param("id") id: string): Promise<{ path: string }> {
    return { path: demoPath(await this.demos.linkToken(id)) };
  }

  /** The login and password again (PFA-343); never logged. */
  @Get(":id/credentials")
  credentials(@Param("id") id: string): Promise<DemoCredentials> {
    return this.demos.credentials(id);
  }

  /** A new password, for an older account or to cut off the old one; the link is untouched. */
  @Post(":id/password")
  @UseGuards(CsrfGuard)
  @HttpCode(HttpStatus.OK)
  async newPassword(@Param("id") id: string): Promise<DemoCredentials> {
    const credentials = await this.demos.newPassword(id);
    this.logger.info(
      { "event.category": "iam", "event.action": "demo-password-reset", "demo.id": id },
      "demo account password reset",
    );
    return credentials;
  }

  /** What the visitor did, oldest first, and the images it sent (PFA-339). */
  @Get(":id/activity")
  activityOf(@Param("id") id: string): Promise<DemoActivityView> {
    return this.activity.activity(id);
  }
}
