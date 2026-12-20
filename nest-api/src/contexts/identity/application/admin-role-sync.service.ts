import { AccountRepository } from "@contexts/identity/domain/ports/account.repository";
import { AdminDesignation } from "@contexts/identity/domain/ports/admin-designation";
import { Injectable, Logger, type OnApplicationBootstrap } from "@nestjs/common";

/**
 * At every boot, the role follows ADMIN_EMAIL (PFA-336): `admin` for that account, `user` for all
 * others. Changing the variable and restarting is how the admin is granted or revoked; no route
 * does it. A database that is down at boot is logged, not fatal: the API still starts.
 */
@Injectable()
export class AdminRoleSync implements OnApplicationBootstrap {
  private readonly logger = new Logger(AdminRoleSync.name);

  constructor(
    private readonly accounts: AccountRepository,
    private readonly designation: AdminDesignation,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.sync();
  }

  async sync() {
    const adminEmailLower = this.designation.adminEmailLower();
    try {
      const counts = await this.accounts.syncAdminRole(adminEmailLower);
      // Counts only: the admin's email is never logged.
      this.logger.log({ event: "identity.admin-role-sync", designated: adminEmailLower !== null, ...counts });
      return counts;
    } catch (error) {
      this.logger.error({ event: "identity.admin-role-sync", outcome: "failed", err: error });
      return null;
    }
  }
}
