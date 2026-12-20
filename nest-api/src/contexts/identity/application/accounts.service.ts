import { randomUUID } from "node:crypto";
import { Account } from "@contexts/identity/domain/account";
import {
  EmailTaken,
  InvalidCredentials,
  SessionAccountGone,
  UnknownAccount,
} from "@contexts/identity/domain/identity-errors";
import type { Registration, SignInResponse } from "@contexts/identity/domain/interfaces/identityTypes";
import { AccountRepository } from "@contexts/identity/domain/ports/account.repository";
import { PasswordHasher } from "@contexts/identity/domain/ports/password-hasher";
import { Injectable } from "@nestjs/common";
import { ACTIVITY_ACTION, ACTIVITY_SUBJECT, ActivityLog } from "@shared-kernel/activity-log";

/**
 * Signing in and up, and the signed-in user's own profile (PFA-279). The session itself is the
 * HTTP edge's business: this service answers who the user is, never how the cookie is kept.
 */
@Injectable()
export class AccountsService {
  constructor(
    private readonly accounts: AccountRepository,
    private readonly passwords: PasswordHasher,
    private readonly activity: ActivityLog,
  ) {}

  async signIn(email: string, password: string): Promise<SignInResponse> {
    const account = await this.accounts.byEmail(email);
    if (!account) throw new UnknownAccount();
    if (!(await this.passwords.matches(password, account.passwordHash))) throw new InvalidCredentials();
    account.assertCanSignIn();
    return { user: account.profile() };
  }

  /** The account a login names, when it is a demo account's (PFA-339): null for any other. */
  async demoAccountIdOf(email: string): Promise<string | null> {
    const account = await this.accounts.byEmail(email);
    return account?.snapshot().isDemo ? account.snapshot().id : null;
  }

  async register(registration: Registration): Promise<SignInResponse> {
    if (await this.accounts.byEmail(registration.email)) throw new EmailTaken();
    const account = Account.register(registration, {
      id: randomUUID(),
      passwordHash: await this.passwords.hash(registration.password),
    });
    await this.accounts.add(account);
    return { user: account.profile() };
  }

  async setLanguage(accountId: string, language: string | undefined): Promise<SignInResponse> {
    const before = (await this.accounts.byId(accountId))?.profile().language ?? null;
    const user = (await this.accounts.setLanguage(accountId, language)).profile();
    await this.activity.record({
      ownerId: accountId,
      action: ACTIVITY_ACTION.updated,
      subject: ACTIVITY_SUBJECT.profile,
      label: null,
      before: { language: before },
      after: { language: user.language },
    });
    return { user };
  }

  async profile(accountId: string): Promise<SignInResponse> {
    const account = await this.accounts.byId(accountId);
    if (!account) throw new SessionAccountGone();
    return { user: account.profile() };
  }
}
