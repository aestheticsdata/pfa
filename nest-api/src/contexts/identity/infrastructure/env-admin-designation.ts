import { env } from "@config/env";
import { AdminDesignation } from "@contexts/identity/domain/ports/admin-designation";
import { Injectable } from "@nestjs/common";

/** The admin is whoever ADMIN_EMAIL names (the API's pm2 ecosystem file on ks-b); unset means no admin. */
@Injectable()
export class EnvAdminDesignation extends AdminDesignation {
  adminEmailLower(): string | null {
    const email = env.adminEmail?.trim();
    return email ? email.toLowerCase() : null;
  }
}
