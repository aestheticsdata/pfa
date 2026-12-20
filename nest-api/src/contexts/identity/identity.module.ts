import { AccountsService } from "@contexts/identity/application/accounts.service";
import { AdminRoleSync } from "@contexts/identity/application/admin-role-sync.service";
import { DemoAccountsService } from "@contexts/identity/application/demo-accounts.service";
import { SignInFlowService } from "@contexts/identity/application/sign-in-flow.service";
import { SyntheticAccountsService } from "@contexts/identity/application/synthetic-accounts.service";
import { AccountRepository } from "@contexts/identity/domain/ports/account.repository";
import { AccountPurger } from "@contexts/identity/domain/ports/account-purger";
import { AdminDesignation } from "@contexts/identity/domain/ports/admin-designation";
import { DemoAccountRepository } from "@contexts/identity/domain/ports/demo-account.repository";
import { DemoLinkThrottle } from "@contexts/identity/domain/ports/demo-link-throttle";
import { DemoSecrets } from "@contexts/identity/domain/ports/demo-secrets";
import { PasswordHasher } from "@contexts/identity/domain/ports/password-hasher";
import { SessionRegistry } from "@contexts/identity/domain/ports/session-registry";
import { SignInThrottle } from "@contexts/identity/domain/ports/sign-in-throttle";
import { CryptoDemoSecrets } from "@contexts/identity/infrastructure/crypto-demo-secrets";
import { EnvAdminDesignation } from "@contexts/identity/infrastructure/env-admin-designation";
import {
  BcryptPasswordHasher,
  PrismaAccountPurger,
  RedisSessionRegistry,
} from "@contexts/identity/infrastructure/identity-adapters";
import { PrismaAccountRepository } from "@contexts/identity/infrastructure/prisma-account.repository";
import { PrismaDemoAccountRepository } from "@contexts/identity/infrastructure/prisma-demo-account.repository";
import { RedisDemoLinkThrottle } from "@contexts/identity/infrastructure/redis-demo-link-throttle";
import { RedisSignInThrottle } from "@contexts/identity/infrastructure/redis-sign-in-throttle";
import { AdminController } from "@contexts/identity/interface/admin.controller";
import { AdminDemoAccountsController } from "@contexts/identity/interface/admin-demo-accounts.controller";
import { DemoController } from "@contexts/identity/interface/demo.controller";
import { AdminGuard } from "@contexts/identity/interface/guards/admin.guard";
import { SyntheticIpGuard } from "@contexts/identity/interface/guards/synthetic-ip.guard";
import { SyntheticAccountsController } from "@contexts/identity/interface/synthetic-accounts.controller";
import { UsersController } from "@contexts/identity/interface/users.controller";
import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";

/**
 * The identity and access context (PFA-279): accounts, sign-in, sessions, the bot accounts. A
 * generic subdomain, kept thin; every other context learns of a user only its ID (`GetUserId`).
 */
@Module({
  controllers: [
    UsersController,
    SyntheticAccountsController,
    AdminController,
    AdminDemoAccountsController,
    DemoController,
  ],
  providers: [
    AccountsService,
    SyntheticAccountsService,
    SignInFlowService,
    AdminRoleSync,
    AdminGuard,
    DemoAccountsService,
    { provide: AdminDesignation, useClass: EnvAdminDesignation },
    { provide: AccountRepository, useClass: PrismaAccountRepository },
    { provide: PasswordHasher, useClass: BcryptPasswordHasher },
    { provide: SessionRegistry, useClass: RedisSessionRegistry },
    { provide: SignInThrottle, useClass: RedisSignInThrottle },
    { provide: AccountPurger, useClass: PrismaAccountPurger },
    { provide: DemoAccountRepository, useClass: PrismaDemoAccountRepository },
    { provide: DemoSecrets, useClass: CryptoDemoSecrets },
    { provide: DemoLinkThrottle, useClass: RedisDemoLinkThrottle },
    // Global: a bot session must be refused on every route, not only the ones under /users.
    { provide: APP_GUARD, useClass: SyntheticIpGuard },
  ],
  // The admin screens of other contexts (PFA-337→340) put `AdminGuard` on their routes.
  exports: [AccountRepository, AdminGuard],
})
export class IdentityModule {}
