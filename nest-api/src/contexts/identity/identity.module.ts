import { AccountsService } from "@contexts/identity/application/accounts.service";
import { AdminRoleSync } from "@contexts/identity/application/admin-role-sync.service";
import { DemoAccountsService } from "@contexts/identity/application/demo-accounts.service";
import { DemoActivityService } from "@contexts/identity/application/demo-activity.service";
import { DemoMailboxesService } from "@contexts/identity/application/demo-mailboxes.service";
import { DemoQuotasService } from "@contexts/identity/application/demo-quotas.service";
import { KeepsakeNewsService } from "@contexts/identity/application/keepsake-news.service";
import { SignInFlowService } from "@contexts/identity/application/sign-in-flow.service";
import { SyntheticAccountsService } from "@contexts/identity/application/synthetic-accounts.service";
import { AccountRepository } from "@contexts/identity/domain/ports/account.repository";
import { AccountFiles } from "@contexts/identity/domain/ports/account-files";
import { AccountPurger } from "@contexts/identity/domain/ports/account-purger";
import { AdminDesignation } from "@contexts/identity/domain/ports/admin-designation";
import { DemoAccountRepository } from "@contexts/identity/domain/ports/demo-account.repository";
import { DemoActivityRepository } from "@contexts/identity/domain/ports/demo-activity.repository";
import { DemoLinkThrottle } from "@contexts/identity/domain/ports/demo-link-throttle";
import { DemoQuotaLedger } from "@contexts/identity/domain/ports/demo-quota-ledger";
import { DemoSecrets } from "@contexts/identity/domain/ports/demo-secrets";
import { Keepsake } from "@contexts/identity/domain/ports/keepsake";
import { MailboxHost } from "@contexts/identity/domain/ports/mailbox-host";
import { PasswordHasher } from "@contexts/identity/domain/ports/password-hasher";
import { SessionRegistry } from "@contexts/identity/domain/ports/session-registry";
import { SignInThrottle } from "@contexts/identity/domain/ports/sign-in-throttle";
import { WelcomeMailer } from "@contexts/identity/domain/ports/welcome-mailer";
import { CryptoDemoSecrets } from "@contexts/identity/infrastructure/crypto-demo-secrets";
import { EnvAdminDesignation } from "@contexts/identity/infrastructure/env-admin-designation";
import {
  BcryptPasswordHasher,
  PrismaAccountPurger,
  RedisSessionRegistry,
} from "@contexts/identity/infrastructure/identity-adapters";
import { KeepsakeOverHttp } from "@contexts/identity/infrastructure/keepsake-over-http";
import { LocalAccountFiles } from "@contexts/identity/infrastructure/local-account-files";
import { PostwellMailboxHost } from "@contexts/identity/infrastructure/postwell-mailbox-host";
import { PrismaAccountRepository } from "@contexts/identity/infrastructure/prisma-account.repository";
import { PrismaDemoAccountRepository } from "@contexts/identity/infrastructure/prisma-demo-account.repository";
import { PrismaDemoActivityRepository } from "@contexts/identity/infrastructure/prisma-demo-activity.repository";
import { PrismaDemoQuotaLedger } from "@contexts/identity/infrastructure/prisma-demo-quota-ledger";
import { RedisDemoLinkThrottle } from "@contexts/identity/infrastructure/redis-demo-link-throttle";
import { RedisSignInThrottle } from "@contexts/identity/infrastructure/redis-sign-in-throttle";
import { SmtpWelcomeMailer } from "@contexts/identity/infrastructure/smtp-welcome-mailer";
import { AdminController } from "@contexts/identity/interface/admin.controller";
import { AdminDemoAccountsController } from "@contexts/identity/interface/admin-demo-accounts.controller";
import { AdminNotificationsController } from "@contexts/identity/interface/admin-notifications.controller";
import { DemoController } from "@contexts/identity/interface/demo.controller";
import { DemoCleanupCron } from "@contexts/identity/interface/demo-cleanup.cron";
import { AdminGuard } from "@contexts/identity/interface/guards/admin.guard";
import { SyntheticIpGuard } from "@contexts/identity/interface/guards/synthetic-ip.guard";
import { DemoQuotaInterceptor } from "@contexts/identity/interface/interceptors/demo-quota.interceptor";
import { KeepsakeCron } from "@contexts/identity/interface/keepsake.cron";
import { SyntheticAccountsController } from "@contexts/identity/interface/synthetic-accounts.controller";
import { UsersController } from "@contexts/identity/interface/users.controller";
import { Global, Module } from "@nestjs/common";
import { APP_GUARD, APP_INTERCEPTOR } from "@nestjs/core";
import { ActivityLog } from "@shared-kernel/activity-log";

/**
 * The identity and access context (PFA-279): accounts, sign-in, sessions, the bot accounts. A
 * generic subdomain, kept thin; every other context learns of a user only its ID (`GetUserId`).
 */
// Global: every context's use cases report to the demo activity log (PFA-339), and admin screens of
// other contexts put `AdminGuard` on their routes.
@Global()
@Module({
  controllers: [
    UsersController,
    SyntheticAccountsController,
    AdminController,
    AdminDemoAccountsController,
    AdminNotificationsController,
    DemoController,
  ],
  providers: [
    AccountsService,
    SyntheticAccountsService,
    SignInFlowService,
    AdminRoleSync,
    AdminGuard,
    DemoAccountsService,
    DemoMailboxesService,
    DemoQuotasService,
    DemoCleanupCron,
    KeepsakeNewsService,
    KeepsakeCron,
    DemoActivityService,
    { provide: ActivityLog, useExisting: DemoActivityService },
    { provide: DemoActivityRepository, useClass: PrismaDemoActivityRepository },
    { provide: AdminDesignation, useClass: EnvAdminDesignation },
    { provide: AccountRepository, useClass: PrismaAccountRepository },
    { provide: PasswordHasher, useClass: BcryptPasswordHasher },
    { provide: SessionRegistry, useClass: RedisSessionRegistry },
    { provide: SignInThrottle, useClass: RedisSignInThrottle },
    { provide: AccountPurger, useClass: PrismaAccountPurger },
    { provide: DemoAccountRepository, useClass: PrismaDemoAccountRepository },
    { provide: DemoSecrets, useClass: CryptoDemoSecrets },
    { provide: MailboxHost, useClass: PostwellMailboxHost },
    { provide: Keepsake, useClass: KeepsakeOverHttp },
    { provide: WelcomeMailer, useClass: SmtpWelcomeMailer },
    { provide: DemoLinkThrottle, useClass: RedisDemoLinkThrottle },
    { provide: DemoQuotaLedger, useClass: PrismaDemoQuotaLedger },
    { provide: AccountFiles, useClass: LocalAccountFiles },
    // Global: a bot session must be refused on every route, not only the ones under /users.
    { provide: APP_GUARD, useClass: SyntheticIpGuard },
    // Global, so it runs before a route's own interceptors (multer): demo quotas, PFA-338.
    { provide: APP_INTERCEPTOR, useClass: DemoQuotaInterceptor },
  ],
  // The admin screens of other contexts (PFA-337→340) put `AdminGuard` on their routes.
  // Budget planning claims a demo account's category creations through `DemoQuotasService` (PFA-338).
  // Every context records a demo account's actions through `ActivityLog` (PFA-339).
  exports: [AccountRepository, AdminGuard, DemoQuotasService, ActivityLog, DemoActivityService],
})
export class IdentityModule {}
