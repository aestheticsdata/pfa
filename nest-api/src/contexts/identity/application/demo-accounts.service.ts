import { randomUUID } from "node:crypto";
import { DemoActivityService } from "@contexts/identity/application/demo-activity.service";
import { DemoMailboxesService } from "@contexts/identity/application/demo-mailboxes.service";
import { Account } from "@contexts/identity/domain/account";
import {
  DEMO_EMAIL_DOMAIN,
  DEMO_SIGN_IN,
  DemoAccount,
  demoLinkPath,
  MAX_LIVE_DEMO_ACCOUNTS,
} from "@contexts/identity/domain/demo-account";
import { quotaView } from "@contexts/identity/domain/demo-quota";
import {
  DemoAccountExpired,
  DemoLimitReached,
  DemoMailboxUnavailable,
  InvalidDemoLink,
  UnknownDemoAccount,
} from "@contexts/identity/domain/identity-errors";
import type {
  DemoAccess,
  DemoAccountListing,
  DemoAccountPatch,
  DemoAccountView,
  DemoCleanupReport,
  DemoCredentials,
  DemoSelfStatus,
  DemoSignInAt,
  GeneratedDemoAccount,
} from "@contexts/identity/domain/interfaces/demoAccountTypes";
import type { DemoMailboxView } from "@contexts/identity/domain/interfaces/demoMailboxTypes";
import type { SignInResponse } from "@contexts/identity/domain/interfaces/identityTypes";
import { AccountRepository } from "@contexts/identity/domain/ports/account.repository";
import { AccountFiles } from "@contexts/identity/domain/ports/account-files";
import { DemoAccountRepository } from "@contexts/identity/domain/ports/demo-account.repository";
import { DemoQuotaLedger } from "@contexts/identity/domain/ports/demo-quota-ledger";
import { DemoSecrets } from "@contexts/identity/domain/ports/demo-secrets";
import { PasswordHasher } from "@contexts/identity/domain/ports/password-hasher";
import { SessionRegistry } from "@contexts/identity/domain/ports/session-registry";
import { ROLE } from "@contexts/identity/domain/role";
import { Injectable } from "@nestjs/common";

/** The name every demo account carries: the recipient's own stays in the admin's list. */
const DEMO_ACCOUNT_NAME = "Demo";
/** The demo is shown to French recruiters first; the visitor can switch language from the menu. */
const DEMO_LANGUAGE = "fr";
/** A clash on a random login tag is near impossible; a few tries settle it for good. */
const LOGIN_TRIES = 5;

/**
 * Recruiter demo accounts (PFA-337): the admin generates one per recipient, with sample data, a
 * link that signs the visitor straight in, and a login and password. Every lookup is by the demo
 * row, so an account that is not a demo account is never reached from here.
 */
@Injectable()
export class DemoAccountsService {
  // biome-ignore lint/complexity/useMaxParams: Nest injects each port as its own constructor parameter.
  constructor(
    private readonly accounts: AccountRepository,
    private readonly demos: DemoAccountRepository,
    private readonly secrets: DemoSecrets,
    private readonly passwords: PasswordHasher,
    private readonly quotas: DemoQuotaLedger,
    private readonly sessions: SessionRegistry,
    private readonly files: AccountFiles,
    private readonly activity: DemoActivityService,
    private readonly mailboxes: DemoMailboxesService,
  ) {}

  /** The password and the token in clear: neither is kept so; both are sealed for the admin to copy again. */
  async generate(request: DemoAccountPatch): Promise<GeneratedDemoAccount> {
    const now = new Date();
    const all = await this.demos.all();
    if (all.filter((demo) => demo.isUsable(now)).length >= MAX_LIVE_DEMO_ACCOUNTS) {
      throw new DemoLimitReached(MAX_LIVE_DEMO_ACCOUNTS);
    }

    const number = Math.max(0, ...all.map((demo) => demo.snapshot().number)) + 1;
    const login = await this.freeLogin(number);
    const password = this.secrets.newPassword();
    const link = this.secrets.newLink();
    const account = Account.register(
      { name: DEMO_ACCOUNT_NAME, email: login, password, language: DEMO_LANGUAGE, registerDate: now },
      { id: randomUUID(), passwordHash: await this.passwords.hash(password), isDemo: true },
    );
    const demo = DemoAccount.create({
      ...request,
      id: randomUUID(),
      number,
      userId: account.profile().id,
      tokenHash: link.tokenHash,
      tokenCipher: link.tokenCipher,
      passwordCipher: this.secrets.sealPassword(password),
      createdAt: now,
      firstUsedAt: null,
      deletedAt: null,
      mailbox: null,
    });

    await this.demos.provision(account, { demo: demo.snapshot(), today: now });
    const generated = { account: demo.view(now), token: link.token, login, password };
    // After the account and outside its transaction (PFA-351): without an answer it has no mailbox yet.
    return this.mailboxes.isConnected() ? { ...generated, mailbox: await this.mailboxes.obtain(demo.id) } : generated;
  }

  /** Newest first. */
  /** Each with what it used of its quotas (PFA-338); null once the account is deleted. */
  async list(): Promise<DemoAccountListing[]> {
    const now = new Date();
    const demos = await this.demos.all();
    const counts = await this.quotas.counts(demos.flatMap((demo) => (demo.userId ? [demo.userId] : [])));
    const access = await this.access(demos.filter((demo) => demo.isUsable(now)));
    const unread = await this.activity.unreadAccounts();
    return demos
      .map((demo) => ({
        ...demo.view(now),
        quotas: demo.userId ? quotaView(counts.get(demo.userId) ?? []) : null,
        hasPassword: demo.snapshot().passwordCipher !== null,
        login: null,
        linkPath: null,
        password: null,
        unread: unread.has(demo.id),
        ...(this.mailboxes.isConnected() && { mailbox: null }),
        ...access.get(demo.id),
      }))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async update(id: string, patch: DemoAccountPatch): Promise<DemoAccountView> {
    const demo = await this.find(id);
    demo.update(patch);
    await this.demos.save(demo);
    void this.mailboxes.followEnd(demo.id);
    return demo.view(new Date());
  }

  /**
   * Deletes the demo account and everything it owns (PFA-340), at any time, used or not: its rows,
   * its receipt files and their backup copies, its sessions, its link. The row stays in the list
   * as deleted. Reached by the demo row's id only, and refused for any account not flagged demo or
   * holding the admin role, here and again in the deletion's own transaction. Idempotent.
   */
  async remove(id: string): Promise<DemoAccountView> {
    const demo = await this.find(id);
    const now = new Date();
    const userId = demo.userId;
    if (userId) {
      const account = (await this.accounts.byId(userId))?.snapshot();
      if (account && (!account.isDemo || account.role !== ROLE.user)) throw new UnknownDemoAccount();
      await this.demos.erase(demo.id, now);
      await this.sessions.revokeAll(userId);
      await this.files.removeAll(userId);
    } else {
      await this.demos.erase(demo.id, now);
    }
    await this.mailboxes.remove(demo.id);
    demo.markDeleted(now);
    return demo.view(now);
  }

  /**
   * The cleanup job (PFA-340): every demo account past its own lifetime is deleted; unused links
   * and accounts still within their lifetime are kept. One failure does not keep the others: it
   * is reported, and the next run tries it again.
   */
  async removeExpired(now: Date): Promise<DemoCleanupReport> {
    const expired = (await this.demos.all()).filter((demo) => demo.isExpired(now));
    const report: DemoCleanupReport = { deleted: 0, failed: [] };
    for (const demo of expired) {
      try {
        await this.remove(demo.id);
        report.deleted++;
      } catch (error) {
        report.failed.push({ id: demo.id, reason: error instanceof Error ? error.message : String(error) });
      }
    }
    return report;
  }

  /** The same link again, for the admin to copy: only while the account can still be used. */
  async linkToken(id: string): Promise<string> {
    const demo = await this.find(id);
    const token = demo.isUsable(new Date()) ? this.secrets.revealToken(demo.snapshot().tokenCipher) : null;
    if (!token) throw new UnknownDemoAccount();
    return token;
  }

  /**
   * The login and password again, for the admin to copy (PFA-343): only while the account can
   * still be used, and only when the password was sealed (an older account gets a new one first).
   */
  async credentials(id: string): Promise<DemoCredentials> {
    const demo = await this.usableDemo(id);
    const cipher = demo.snapshot().passwordCipher;
    const password = cipher ? this.secrets.revealPassword(cipher) : null;
    if (!password) throw new UnknownDemoAccount();
    return { login: await this.loginOf(demo), password };
  }

  /**
   * A new password for a demo account (PFA-343): for one made before passwords were sealed, or to
   * cut off whoever has the old one. The link is untouched. Demo accounts only, checked again in
   * the write's own transaction.
   */
  async newPassword(id: string): Promise<DemoCredentials> {
    const demo = await this.usableDemo(id);
    const login = await this.loginOf(demo);
    const password = this.secrets.newPassword();
    await this.demos.setPassword(demo.id, {
      passwordHash: await this.passwords.hash(password),
      passwordCipher: this.secrets.sealPassword(password),
    });
    return { login, password };
  }

  /** The mailbox of an account that has none yet, asked for again by the admin (PFA-351). */
  async requestMailbox(id: string): Promise<DemoMailboxView> {
    const demo = await this.usableDemo(id);
    const mailbox = await this.mailboxes.obtain(demo.id);
    if (!mailbox) throw new DemoMailboxUnavailable();
    return mailbox;
  }

  /** A visit of the link: that account, and only that one, while it can still be used. */
  async signInWithLink(token: string): Promise<SignInResponse> {
    const now = new Date();
    const demo = await this.demos.byTokenHash(this.secrets.hashToken(token));
    if (!demo) throw new InvalidDemoLink();
    if (!demo.userId || !demo.isUsable(now)) {
      // The link of a known account, past its lifetime: logged on that account (PFA-339).
      await this.activity.signInRefused(demo, DEMO_SIGN_IN.link);
      throw new InvalidDemoLink();
    }
    const account = await this.accounts.byId(demo.userId);
    if (!account?.snapshot().isDemo) throw new InvalidDemoLink();
    await this.signedIn(demo, { now, method: DEMO_SIGN_IN.link });
    return { user: account.profile() };
  }

  /**
   * After a successful sign-in with a demo account's password: refused once its lifetime is over;
   * otherwise its sample data is topped up and the first one starts the lifetime. Any other
   * account passes untouched.
   */
  async checkPasswordSignIn(userId: string): Promise<void> {
    const demo = await this.demos.byUserId(userId);
    if (!demo) return;
    const now = new Date();
    if (!demo.isUsable(now)) {
      await this.activity.signInRefused(demo, DEMO_SIGN_IN.password);
      throw new DemoAccountExpired();
    }
    await this.signedIn(demo, { now, method: DEMO_SIGN_IN.password });
  }

  /**
   * A wrong password for a demo account's login: logged on that account (PFA-339), without who
   * tried. Any other login passes untouched.
   */
  async passwordRefused(userId: string): Promise<void> {
    const demo = await this.demos.byUserId(userId);
    if (demo) await this.activity.signInRefused(demo, DEMO_SIGN_IN.password);
  }

  /** What the demo account knows of itself: its lifetime, never who it was made for. */
  async self(userId: string): Promise<DemoSelfStatus> {
    const demo = await this.demos.byUserId(userId);
    if (!demo) throw new UnknownDemoAccount();
    const counts = await this.quotas.counts([userId]);
    return { ...demo.selfView(), quotas: quotaView(counts.get(userId) ?? []) };
  }

  /**
   * Every sign-in of a demo account: its sample data is topped up to today, so a recruiter who
   * opens the link days later never lands on an empty day; the first one starts the lifetime.
   */
  private async signedIn(demo: DemoAccount, { now, method }: DemoSignInAt): Promise<void> {
    await this.demos.topUpSampleData(demo.id, now);
    const first = demo.recordSignIn(now);
    if (first) {
      await this.demos.markFirstUse(demo.id, now);
      // Not awaited: a sign-in never waits for the mail app (PFA-351).
      void this.mailboxes.followEnd(demo.id);
    }
    // After the top-up: its rows are sample data, never part of the visitor's activity.
    await this.activity.signedIn(demo, method, first);
  }

  /** A demo account that can still be used, whose user is a demo user: never the admin, never a normal account. */
  private async usableDemo(id: string): Promise<DemoAccount> {
    const demo = await this.find(id);
    if (!demo.userId || !demo.isUsable(new Date())) throw new UnknownDemoAccount();
    const account = (await this.accounts.byId(demo.userId))?.snapshot();
    if (!account?.isDemo || account.role !== ROLE.user) throw new UnknownDemoAccount();
    return demo;
  }

  private async loginOf(demo: DemoAccount): Promise<string> {
    const account = demo.userId ? await this.accounts.byId(demo.userId) : null;
    if (!account) throw new UnknownDemoAccount();
    return account.snapshot().email;
  }

  /**
   * Each live demo row's link, login and password, by demo id (PFA-344): a handful of accounts at
   * most. Only for a user flagged demo, never the admin or a normal account.
   */
  private async access(demos: DemoAccount[]): Promise<Map<string, DemoAccess>> {
    const pairs = await Promise.all(
      demos.map(async (demo) => {
        const account = demo.userId ? (await this.accounts.byId(demo.userId))?.snapshot() : null;
        if (!account?.isDemo || account.role !== ROLE.user) return null;
        const { tokenCipher, passwordCipher } = demo.snapshot();
        const token = this.secrets.revealToken(tokenCipher);
        const access: DemoAccess = {
          login: account.email,
          linkPath: token ? demoLinkPath(token) : null,
          password: passwordCipher ? this.secrets.revealPassword(passwordCipher) : null,
          ...(this.mailboxes.isConnected() && { mailbox: this.mailboxes.view(demo) }),
        };
        return [demo.id, access] as const;
      }),
    );
    return new Map(pairs.filter((pair) => pair !== null));
  }

  private async find(id: string): Promise<DemoAccount> {
    const demo = await this.demos.byId(id);
    if (!demo) throw new UnknownDemoAccount();
    return demo;
  }

  private async freeLogin(number: number): Promise<string> {
    for (let attempt = 0; attempt < LOGIN_TRIES; attempt++) {
      const login = `demo-${number}-${this.secrets.newLoginTag()}@${DEMO_EMAIL_DOMAIN}`;
      if (!(await this.accounts.byEmail(login))) return login;
    }
    throw new Error("No free demo login after several tries");
  }
}
