import { SyntheticAccountsService } from "@contexts/identity/application/synthetic-accounts.service";
import type { PurgeCounts } from "@contexts/identity/domain/interfaces/identityTypes";
import { SyntheticAdminGuard } from "@contexts/identity/interface/guards/synthetic-admin.guard";
import { Controller, Delete, HttpCode, HttpStatus, Param, Post, UseGuards } from "@nestjs/common";
import { ApiExcludeController } from "@nestjs/swagger";
import { InjectPinoLogger, PinoLogger } from "nestjs-pino";

/**
 * Called by the bot runner on ks-b, on behalf of the bot back-office (PFA-127). Never public: see
 * `SyntheticAdminGuard`. Each call leaves one ECS line, so "who switched this bot off, when" is a
 * single search.
 */
// Not in the OpenAPI document (PFA-314): loopback only, and the guard's 404 means it never admits to existing.
@ApiExcludeController()
@Controller("internal/synthetic/accounts")
@UseGuards(SyntheticAdminGuard)
export class SyntheticAccountsController {
  constructor(
    private readonly accounts: SyntheticAccountsService,
    @InjectPinoLogger(SyntheticAccountsController.name) private readonly logger: PinoLogger,
  ) {}

  @Post(":email/disable")
  @HttpCode(HttpStatus.OK)
  async disable(@Param("email") email: string): Promise<{ email: string; disabledAt: Date }> {
    const result = await this.accounts.disable(email);
    this.logger.warn(
      { "event.category": "iam", "event.action": "synthetic-account-disabled", "user.name": result.email },
      "synthetic account disabled",
    );
    return result;
  }

  @Delete(":email")
  @HttpCode(HttpStatus.OK)
  async purge(@Param("email") email: string): Promise<{ email: string; deleted: PurgeCounts }> {
    const result = await this.accounts.purge(email);
    this.logger.warn(
      { "event.category": "iam", "event.action": "synthetic-account-purged", "user.name": result.email },
      "synthetic account purged",
    );
    return result;
  }
}
