import { AccountsService } from "@contexts/identity/application/accounts.service";
import { DemoAccountsService } from "@contexts/identity/application/demo-accounts.service";
import { DemoActivityService } from "@contexts/identity/application/demo-activity.service";
import { DemoMailboxesService } from "@contexts/identity/application/demo-mailboxes.service";
import { SignInFlowService } from "@contexts/identity/application/sign-in-flow.service";
import { Account } from "@contexts/identity/domain/account";
import {
  DEMO_EMAIL_DOMAIN,
  DEMO_SIGN_IN,
  DEMO_STATUS,
  DemoAccount,
  MAX_LIVE_DEMO_ACCOUNTS,
} from "@contexts/identity/domain/demo-account";
import { DEMO_NOTICE } from "@contexts/identity/domain/demo-activity";
import { QUOTA_ACTION, QUOTA_ITEM, withMax } from "@contexts/identity/domain/demo-quota";
import {
  DemoAccountExpired,
  DemoLimitReached,
  InvalidCredentials,
  InvalidDemoLink,
  UnknownDemoAccount,
} from "@contexts/identity/domain/identity-errors";
import type { SignInAttempt } from "@contexts/identity/domain/interfaces/identityTypes";
import { AccountFiles } from "@contexts/identity/domain/ports/account-files";
import type { PasswordHasher } from "@contexts/identity/domain/ports/password-hasher";
import { SessionRegistry } from "@contexts/identity/domain/ports/session-registry";
import { SignInThrottle } from "@contexts/identity/domain/ports/sign-in-throttle";
import { ROLE } from "@contexts/identity/domain/role";
import { BcryptPasswordHasher } from "@contexts/identity/infrastructure/identity-adapters";
import { NotADemoAccount } from "@contexts/identity/infrastructure/prisma-demo-account.repository";
import { FakeMailboxHost, RecordingWelcomeMailer } from "@contexts/identity/infrastructure/testing/fake-mailboxes";
import { InMemoryAccountRepository } from "@contexts/identity/infrastructure/testing/in-memory-accounts";
import {
  InMemoryDemoAccountRepository,
  SequentialDemoSecrets,
} from "@contexts/identity/infrastructure/testing/in-memory-demo-accounts";
import { InMemoryDemoActivityRepository } from "@contexts/identity/infrastructure/testing/in-memory-demo-activity";
import { InMemoryDemoQuotaLedger } from "@contexts/identity/infrastructure/testing/in-memory-demo-quota-ledger";
import { ACTIVITY_ACTION, ACTIVITY_SUBJECT } from "@shared-kernel/activity-log";
import type { ActivityEntry } from "@shared-kernel/interfaces/sharedKernelTypes";
import type { PinoLogger } from "nestjs-pino";

class OpenThrottle extends SignInThrottle {
  async retryAfter(): Promise<number | null> {
    return null;
  }
  async recordAttempt(): Promise<void> {}
  async clear(): Promise<void> {}
}

class NoSessions extends SessionRegistry {
  async track(): Promise<void> {}
  async untrack(): Promise<void> {}
  async revokeAll(): Promise<void> {}
}

class RecordingSessions extends SessionRegistry {
  readonly revoked: string[] = [];
  async track(): Promise<void> {}
  async untrack(): Promise<void> {}
  async revokeAll(accountId: string): Promise<void> {
    this.revoked.push(accountId);
  }
}

class RecordingFiles extends AccountFiles {
  readonly removed: string[] = [];
  async removeAll(userId: string): Promise<void> {
    this.removed.push(userId);
  }
}

/** bcrypt at its lowest cost: the stored hash is a real one, and the tests stay fast. */
class FastBcrypt extends BcryptPasswordHasher {
  hash(password: string): Promise<string> {
    return import("bcryptjs").then((bcrypt) => bcrypt.hash(password, 4));
  }
}

const silentLogger = () => ({ error: jest.fn() }) as unknown as PinoLogger;

const NOW = new Date("2026-12-20T10:00:00Z");
const HOUR = 60 * 60 * 1000;

const admin = Account.restore({
  id: "admin-1",
  name: "Owner",
  email: "owner@example.com",
  passwordHash: "x",
  baseCurrency: "EUR",
  language: "fr",
  registerDate: new Date("2020-01-01"),
  isSynthetic: false,
  disabledAt: null,
  role: ROLE.admin,
  isDemo: false,
});

const setup = () => {
  const accounts = new InMemoryAccountRepository([admin]);
  const demos = new InMemoryDemoAccountRepository(accounts);
  const passwords: PasswordHasher = new FastBcrypt();
  const quotas = new InMemoryDemoQuotaLedger(() => true);
  const sessions = new RecordingSessions();
  const files = new RecordingFiles();
  const log = new InMemoryDemoActivityRepository();
  const activity = new DemoActivityService(demos, log, silentLogger());
  const secrets = new SequentialDemoSecrets();
  // Not connected: the mailboxes have their own spec (PFA-351).
  const mailboxes = new DemoMailboxesService(
    accounts,
    demos,
    secrets,
    new FakeMailboxHost(false),
    new RecordingWelcomeMailer(),
  );
  const service = new DemoAccountsService(
    accounts,
    demos,
    secrets,
    passwords,
    quotas,
    sessions,
    files,
    activity,
    mailboxes,
  );
  const signInFlow = new SignInFlowService(
    new AccountsService(accounts, passwords, activity),
    new OpenThrottle(),
    new NoSessions(),
    service,
  );
  return { accounts, demos, service, signInFlow, quotas, sessions, files, log, activity };
};

const attempt = (email: string): SignInAttempt => ({ email, ip: "203.0.113.1", exempt: false });

/** PFA-337 — generating recruiter demo accounts, and getting into one by link or by password. */
describe("DemoAccountsService", () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: NOW, doNotFake: ["nextTick", "setImmediate"] });
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  describe("generate", () => {
    it("creates a demo account with an empty form, seeded on its own data only", async () => {
      const { service, accounts, demos } = setup();
      const created = await service.generate({});

      const account = await accounts.byEmail(created.login);
      expect(account?.snapshot()).toMatchObject({ isDemo: true, role: ROLE.user, isSynthetic: false });
      expect(created.login.endsWith(`@${DEMO_EMAIL_DOMAIN}`)).toBe(true);
      expect(demos.seeded).toEqual([{ userId: account?.snapshot().id, today: NOW }]);
      expect(created.account).toMatchObject({ status: DEMO_STATUS.pending, lifetimeHours: 168, label: null });
    });

    it("keeps any subset of the recipient fields", async () => {
      const { service } = setup();
      const created = await service.generate({
        label: "Acme",
        linkedinUrl: "https://linkedin.com/in/ada",
        lifetimeHours: 1,
      });
      expect(created.account).toMatchObject({
        label: "Acme",
        recipientName: null,
        linkedinUrl: "https://linkedin.com/in/ada",
        lifetimeHours: 1,
      });
    });

    it("gives two creations different tokens, logins and passwords", async () => {
      const { service } = setup();
      const first = await service.generate({});
      const second = await service.generate({});
      expect(first.token).not.toBe(second.token);
      expect(first.login).not.toBe(second.login);
      expect(first.password).not.toBe(second.password);
      expect([first.account.number, second.account.number]).toEqual([1, 2]);
    });

    it("stores the password hashed, never in clear", async () => {
      const { service, accounts } = setup();
      const { login, password } = await service.generate({});
      const hash = (await accounts.byEmail(login))?.passwordHash ?? "";
      expect(hash).not.toContain(password);
      expect(await new BcryptPasswordHasher().matches(password, hash)).toBe(true);
    });

    it("refuses an eleventh live demo account", async () => {
      const { service } = setup();
      for (let i = 0; i < MAX_LIVE_DEMO_ACCOUNTS; i++) await service.generate({});
      await expect(service.generate({})).rejects.toBeInstanceOf(DemoLimitReached);
    });

    it("lets an expired account free its place", async () => {
      const { service } = setup();
      const first = await service.generate({ lifetimeHours: 1 });
      for (let i = 1; i < MAX_LIVE_DEMO_ACCOUNTS; i++) await service.generate({});
      await service.signInWithLink(first.token);
      jest.setSystemTime(new Date(NOW.getTime() + 2 * HOUR));
      await expect(service.generate({})).resolves.toBeDefined();
    });
  });

  describe("list", () => {
    it("returns the demo accounts only, newest first", async () => {
      const { service } = setup();
      await service.generate({ label: "First" });
      jest.setSystemTime(new Date(NOW.getTime() + HOUR));
      await service.generate({});

      const list = await service.list();
      expect(list.map((row) => [row.number, row.label])).toEqual([
        [2, null],
        [1, "First"],
      ]);
      expect(JSON.stringify(list)).not.toContain(admin.snapshot().email);
    });

    it("shows what each account used of its quotas (PFA-338)", async () => {
      const { service, accounts, quotas } = setup();
      const { login } = await service.generate({});
      const userId = (await accounts.byEmail(login))?.snapshot().id ?? "";
      await quotas.claim({
        userId,
        requests: [withMax({ action: QUOTA_ACTION.image, item: QUOTA_ITEM.receipt, itemId: null })],
      });

      const [row] = await service.list();
      expect(row.quotas?.images).toEqual({ item: QUOTA_ITEM.receipt, used: 1, max: 3 });
      expect(row.quotas?.creations.every((meter) => meter.used === 0 && meter.max === 4)).toBe(true);
    });
  });

  describe("update", () => {
    it("edits the recipient fields and the lifetime", async () => {
      const { service } = setup();
      const { account } = await service.generate({ label: "Acme" });
      const updated = await service.update(account.id, { recipientName: "Ada", lifetimeHours: 48 });
      expect(updated).toMatchObject({ label: "Acme", recipientName: "Ada", lifetimeHours: 48 });
      expect((await service.list())[0]).toMatchObject({ recipientName: "Ada", lifetimeHours: 48 });
    });

    it("refuses an unknown id", async () => {
      await expect(setup().service.update("nope", {})).rejects.toBeInstanceOf(UnknownDemoAccount);
    });
  });

  describe("signInWithLink", () => {
    it("signs into that account, and only that one, visit after visit", async () => {
      const { service } = setup();
      const first = await service.generate({});
      const second = await service.generate({});

      const visit = await service.signInWithLink(first.token);
      expect(visit.user).toMatchObject({ email: first.login, isDemo: true });
      expect((await service.signInWithLink(first.token)).user.email).toBe(first.login);
      expect((await service.signInWithLink(second.token)).user.email).toBe(second.login);
    });

    it("refuses an unknown token", async () => {
      const { service } = setup();
      await service.generate({});
      await expect(service.signInWithLink("token-999")).rejects.toBeInstanceOf(InvalidDemoLink);
    });

    it("refuses an expired account's link", async () => {
      const { service } = setup();
      const { token } = await service.generate({ lifetimeHours: 1 });
      await service.signInWithLink(token);
      jest.setSystemTime(new Date(NOW.getTime() + HOUR));
      await expect(service.signInWithLink(token)).rejects.toBeInstanceOf(InvalidDemoLink);
    });

    it("refuses a revoked (deleted) account's link", async () => {
      const { service, demos } = setup();
      const { token } = await service.generate({});
      demos.rows[0] = DemoAccount.restore({ ...demos.rows[0].snapshot(), userId: null, deletedAt: NOW });
      await expect(service.signInWithLink(token)).rejects.toBeInstanceOf(InvalidDemoLink);
    });

    it("sets firstUsedAt on the first visit only", async () => {
      const { service } = setup();
      const { token } = await service.generate({});
      await service.signInWithLink(token);
      jest.setSystemTime(new Date(NOW.getTime() + HOUR));
      await service.signInWithLink(token);

      const [row] = await service.list();
      expect(row.firstUsedAt).toEqual(NOW);
      expect(row.deletesAt).toEqual(new Date(NOW.getTime() + 168 * HOUR));
      expect(row.status).toBe(DEMO_STATUS.active);
    });
  });

  describe("password sign-in", () => {
    it("works through the normal sign-in with the returned credentials, and starts the lifetime", async () => {
      const { service, signInFlow } = setup();
      const { login, password } = await service.generate({});

      const result = await signInFlow.signIn({ ...attempt(login), password });
      expect(result.user.email).toBe(login);
      jest.setSystemTime(new Date(NOW.getTime() + HOUR));
      await signInFlow.signIn({ ...attempt(login), password });

      expect((await service.list())[0].firstUsedAt).toEqual(NOW);
    });

    it("a link visit after a password sign-in keeps the first date", async () => {
      const { service, signInFlow } = setup();
      const { login, password, token } = await service.generate({});
      await signInFlow.signIn({ ...attempt(login), password });
      jest.setSystemTime(new Date(NOW.getTime() + HOUR));
      await service.signInWithLink(token);
      expect((await service.list())[0].firstUsedAt).toEqual(NOW);
    });

    it("is refused once the lifetime is over", async () => {
      const { service, signInFlow } = setup();
      const { login, password } = await service.generate({ lifetimeHours: 1 });
      await signInFlow.signIn({ ...attempt(login), password });
      jest.setSystemTime(new Date(NOW.getTime() + 2 * HOUR));
      await expect(signInFlow.signIn({ ...attempt(login), password })).rejects.toBeInstanceOf(DemoAccountExpired);
    });

    it("leaves any other account untouched", async () => {
      const { service } = setup();
      await expect(service.checkPasswordSignIn(admin.snapshot().id)).resolves.toBeUndefined();
    });
  });

  describe("sample data top-up", () => {
    const LATER = new Date(NOW.getTime() + 6 * 24 * HOUR);

    it("tops the demo account up at every link visit, on the day of the visit", async () => {
      const { service, demos } = setup();
      const { account, token } = await service.generate({});
      await service.signInWithLink(token);
      jest.setSystemTime(LATER);
      await service.signInWithLink(token);
      expect(demos.topUps).toEqual([
        { id: account.id, today: NOW },
        { id: account.id, today: LATER },
      ]);
    });

    it("tops the demo account up at a password sign-in", async () => {
      const { service, signInFlow, demos } = setup();
      const { account, login, password } = await service.generate({});
      await signInFlow.signIn({ ...attempt(login), password });
      expect(demos.topUps).toEqual([{ id: account.id, today: NOW }]);
    });

    it("never touches a normal or an admin account", async () => {
      const { service, signInFlow, accounts, demos } = setup();
      const passwords = new FastBcrypt();
      const member = Account.restore({
        ...admin.snapshot(),
        id: "member-1",
        email: "member@example.com",
        passwordHash: await passwords.hash("a long enough password"),
        role: ROLE.user,
      });
      await accounts.add(member);
      await signInFlow.signIn({ ...attempt("member@example.com"), password: "a long enough password" });
      await service.checkPasswordSignIn(admin.snapshot().id);
      expect(demos.topUps).toEqual([]);
    });

    it("refuses a link whose row points at an account not flagged demo, and tops nothing up", async () => {
      const { service, demos } = setup();
      const { account, token } = await service.generate({});
      const index = demos.rows.findIndex((row) => row.id === account.id);
      demos.rows[index] = DemoAccount.restore({ ...demos.rows[index].snapshot(), userId: admin.snapshot().id });
      await expect(service.signInWithLink(token)).rejects.toBeInstanceOf(InvalidDemoLink);
      expect(demos.topUps).toEqual([]);
    });

    it("does not top up an expired account", async () => {
      const { service, demos } = setup();
      const { token } = await service.generate({ lifetimeHours: 1 });
      await service.signInWithLink(token);
      jest.setSystemTime(new Date(NOW.getTime() + 2 * HOUR));
      await expect(service.signInWithLink(token)).rejects.toBeInstanceOf(InvalidDemoLink);
      expect(demos.topUps).toHaveLength(1);
    });
  });

  describe("self", () => {
    it("tells the demo account its dates, never who it was made for", async () => {
      const { service, accounts } = setup();
      const { login, token } = await service.generate({ label: "Acme", recipientName: "Ada", notes: "secret" });
      await service.signInWithLink(token);
      const id = (await accounts.byEmail(login))?.snapshot().id ?? "";

      const self = await service.self(id);
      expect(self).toMatchObject({
        lifetimeHours: 168,
        firstUsedAt: NOW,
        deletesAt: new Date(NOW.getTime() + 168 * HOUR),
      });
      expect(JSON.stringify(self)).not.toMatch(/Acme|Ada|secret/);
    });

    it("carries the quota card, nothing used yet (PFA-338)", async () => {
      const { service, accounts } = setup();
      const { login } = await service.generate({});
      const id = (await accounts.byEmail(login))?.snapshot().id ?? "";
      const { quotas } = await service.self(id);
      expect(quotas.images).toEqual({ item: QUOTA_ITEM.receipt, used: 0, max: 3 });
      expect(quotas.settings.map((meter) => [meter.item, meter.max])).toEqual([
        [QUOTA_ITEM.weeklyCeiling, 4],
        [QUOTA_ITEM.budgetAmount, 4],
      ]);
      expect(quotas.edits).toEqual({ used: 0, perItem: 1 });
    });

    it("is not found for an account that is not a demo account", async () => {
      await expect(setup().service.self(admin.snapshot().id)).rejects.toBeInstanceOf(UnknownDemoAccount);
    });
  });

  describe("linkToken", () => {
    it("gives the same link again while the account can be used", async () => {
      const { service } = setup();
      const { account, token } = await service.generate({});
      expect(await service.linkToken(account.id)).toBe(token);
    });

    it("refuses once the account has expired", async () => {
      const { service } = setup();
      const { account, token } = await service.generate({ lifetimeHours: 1 });
      await service.signInWithLink(token);
      jest.setSystemTime(new Date(NOW.getTime() + HOUR));
      await expect(service.linkToken(account.id)).rejects.toBeInstanceOf(UnknownDemoAccount);
    });
  });
  describe("credentials and new password (PFA-343)", () => {
    const pointAt = (demos: InMemoryDemoAccountRepository, id: string, userId: string) => {
      const index = demos.rows.findIndex((row) => row.id === id);
      demos.rows[index] = DemoAccount.restore({ ...demos.rows[index].snapshot(), userId });
    };

    it("gives the same login and password again, and the list shows the login", async () => {
      const { service } = setup();
      const { account, login, password, token } = await service.generate({});
      expect(await service.credentials(account.id)).toEqual({ login, password });
      expect((await service.list())[0]).toMatchObject({
        login,
        hasPassword: true,
        password,
        linkPath: `/demo/${token}`,
      });
    });

    it("an older account with no sealed password gets a new one, that signs in; the old one stops", async () => {
      const { service, demos, signInFlow } = setup();
      const { account, login, password } = await service.generate({});
      demos.rows[0] = DemoAccount.restore({ ...demos.rows[0].snapshot(), passwordCipher: null });
      expect((await service.list())[0].hasPassword).toBe(false);
      await expect(service.credentials(account.id)).rejects.toBeInstanceOf(UnknownDemoAccount);

      const renewed = await service.newPassword(account.id);
      expect(renewed.login).toBe(login);
      expect(renewed.password).not.toBe(password);
      expect(await service.credentials(account.id)).toEqual(renewed);
      await expect(signInFlow.signIn({ ...attempt(login), password: renewed.password })).resolves.toBeDefined();
      await expect(signInFlow.signIn({ ...attempt(login), password })).rejects.toBeDefined();
    });

    it("gives nothing once the account has expired or is deleted, and hides its login", async () => {
      const { service } = setup();
      const expiring = await service.generate({ lifetimeHours: 1 });
      const removed = await service.generate({});
      await service.signInWithLink(expiring.token);
      await service.remove(removed.account.id);
      jest.setSystemTime(new Date(NOW.getTime() + HOUR));
      for (const id of [expiring.account.id, removed.account.id]) {
        await expect(service.credentials(id)).rejects.toBeInstanceOf(UnknownDemoAccount);
        await expect(service.newPassword(id)).rejects.toBeInstanceOf(UnknownDemoAccount);
      }
      const rows = await service.list();
      expect(rows.map(({ login, linkPath, password }) => [login, linkPath, password])).toEqual([
        [null, null, null],
        [null, null, null],
      ]);
    });

    it("never touches the admin or a normal account", async () => {
      const { service, accounts, demos } = setup();
      const member = Account.restore({ ...admin.snapshot(), id: "member-1", email: "m@example.com", role: ROLE.user });
      await accounts.add(member);
      const { account } = await service.generate({});
      for (const userId of ["admin-1", "member-1"]) {
        pointAt(demos, account.id, userId);
        expect((await service.list())[0]).toMatchObject({ login: null, linkPath: null, password: null });
        await expect(service.credentials(account.id)).rejects.toBeInstanceOf(UnknownDemoAccount);
        await expect(service.newPassword(account.id)).rejects.toBeInstanceOf(UnknownDemoAccount);
        await expect(demos.setPassword(account.id, { passwordHash: "h", passwordCipher: "c" })).rejects.toBeInstanceOf(
          NotADemoAccount,
        );
      }
      expect(demos.passwordHashes.size).toBe(0);
    });
  });

  describe("remove (PFA-340)", () => {
    const pointAt = (demos: InMemoryDemoAccountRepository, id: string, userId: string) => {
      const index = demos.rows.findIndex((row) => row.id === id);
      demos.rows[index] = DemoAccount.restore({ ...demos.rows[index].snapshot(), userId });
    };

    it("deletes the account, its sessions and files; the row stays as deleted", async () => {
      const { service, accounts, demos, sessions, files } = setup();
      const { account, login, token } = await service.generate({ label: "Acme" });
      await service.signInWithLink(token);
      const userId = (await accounts.byEmail(login))?.snapshot().id ?? "";

      const removed = await service.remove(account.id);
      expect(removed).toMatchObject({ status: DEMO_STATUS.deleted, deletedAt: NOW, deletesAt: null, label: "Acme" });
      expect(await accounts.byEmail(login)).toBeNull();
      expect(demos.erased).toEqual([userId]);
      expect(sessions.revoked).toEqual([userId]);
      expect(files.removed).toEqual([userId]);
      expect((await service.list())[0]).toMatchObject({ id: account.id, status: DEMO_STATUS.deleted });
    });

    it("works on a never-used account, and its link and password stop working", async () => {
      const { service, signInFlow } = setup();
      const { account, token, login, password } = await service.generate({});
      await service.remove(account.id);
      await expect(service.signInWithLink(token)).rejects.toBeInstanceOf(InvalidDemoLink);
      await expect(signInFlow.signIn({ ...attempt(login), password })).rejects.toBeDefined();
      await expect(service.linkToken(account.id)).rejects.toBeInstanceOf(UnknownDemoAccount);
    });

    it("is idempotent", async () => {
      const { service, demos } = setup();
      const { account } = await service.generate({});
      await service.remove(account.id);
      await expect(service.remove(account.id)).resolves.toMatchObject({ status: DEMO_STATUS.deleted });
      expect(demos.erased).toHaveLength(1);
    });

    it("leaves the other accounts untouched", async () => {
      const { service, accounts } = setup();
      const kept = await service.generate({});
      const gone = await service.generate({});
      const before = accounts.accounts.length;
      await service.remove(gone.account.id);
      expect(accounts.accounts.length).toBe(before - 1);
      expect(await accounts.byEmail(kept.login)).not.toBeNull();
      expect(await accounts.byId(admin.snapshot().id)).not.toBeNull();
      expect((await service.list()).find((row) => row.id === kept.account.id)?.status).toBe(DEMO_STATUS.pending);
    });

    it("never deletes the admin, even passed by its own id", async () => {
      const { service, accounts, demos } = setup();
      await expect(service.remove(admin.snapshot().id)).rejects.toBeInstanceOf(UnknownDemoAccount);
      const { account } = await service.generate({});
      pointAt(demos, account.id, admin.snapshot().id);
      await expect(service.remove(account.id)).rejects.toBeInstanceOf(UnknownDemoAccount);
      await expect(demos.erase(account.id, NOW)).rejects.toBeInstanceOf(NotADemoAccount);
      expect(await accounts.byId(admin.snapshot().id)).not.toBeNull();
      expect(demos.erased).toEqual([]);
    });

    it("never deletes a normal account", async () => {
      const { service, accounts, demos, files, sessions } = setup();
      const member = Account.restore({ ...admin.snapshot(), id: "member-1", email: "m@example.com", role: ROLE.user });
      await accounts.add(member);
      await expect(service.remove("member-1")).rejects.toBeInstanceOf(UnknownDemoAccount);
      const { account } = await service.generate({});
      pointAt(demos, account.id, "member-1");
      await expect(service.remove(account.id)).rejects.toBeInstanceOf(UnknownDemoAccount);
      await expect(demos.erase(account.id, NOW)).rejects.toBeInstanceOf(NotADemoAccount);
      expect(await accounts.byId("member-1")).not.toBeNull();
      expect([demos.erased, files.removed, sessions.revoked]).toEqual([[], [], []]);
    });

    it("refuses an unknown id", async () => {
      await expect(setup().service.remove("nope")).rejects.toBeInstanceOf(UnknownDemoAccount);
    });
  });

  describe("removeExpired (PFA-340)", () => {
    const later = (hours: number) => new Date(NOW.getTime() + hours * HOUR);

    it("deletes each account past its own lifetime, keeps the others and the unused links", async () => {
      const { service } = setup();
      const hour = await service.generate({ lifetimeHours: 1 });
      const week = await service.generate({});
      const custom = await service.generate({ lifetimeHours: 30 });
      const unused = await service.generate({ lifetimeHours: 1 });
      for (const { token } of [hour, week, custom]) await service.signInWithLink(token);

      expect(await service.removeExpired(later(0.5))).toEqual({ deleted: 0, failed: [] });
      expect(await service.removeExpired(later(1))).toEqual({ deleted: 1, failed: [] });
      expect(await service.removeExpired(later(30))).toEqual({ deleted: 1, failed: [] });
      expect(await service.removeExpired(later(167))).toEqual({ deleted: 0, failed: [] });
      expect(await service.removeExpired(later(168))).toEqual({ deleted: 1, failed: [] });

      const status = Object.fromEntries((await service.list()).map((row) => [row.id, row.status]));
      expect(status).toEqual({
        [hour.account.id]: DEMO_STATUS.deleted,
        [week.account.id]: DEMO_STATUS.deleted,
        [custom.account.id]: DEMO_STATUS.deleted,
        [unused.account.id]: DEMO_STATUS.pending,
      });
    });

    it("postpones the deletion when the lifetime is extended", async () => {
      const { service } = setup();
      const { account, token } = await service.generate({ lifetimeHours: 1 });
      await service.signInWithLink(token);
      await service.update(account.id, { lifetimeHours: 48 });
      jest.setSystemTime(later(2));
      expect(await service.removeExpired(later(2))).toEqual({ deleted: 0, failed: [] });
      expect(await service.removeExpired(later(48))).toEqual({ deleted: 1, failed: [] });
    });

    it("never deletes the admin or a normal account, and goes on with the others", async () => {
      const { service, accounts, demos } = setup();
      const hijacked = await service.generate({ lifetimeHours: 1 });
      const expired = await service.generate({ lifetimeHours: 1 });
      await service.signInWithLink(hijacked.token);
      await service.signInWithLink(expired.token);
      const index = demos.rows.findIndex((row) => row.id === hijacked.account.id);
      demos.rows[index] = DemoAccount.restore({ ...demos.rows[index].snapshot(), userId: admin.snapshot().id });

      const report = await service.removeExpired(later(2));
      expect(report.deleted).toBe(1);
      expect(report.failed.map((failure) => failure.id)).toEqual([hijacked.account.id]);
      expect(await accounts.byId(admin.snapshot().id)).not.toBeNull();
    });
  });

  describe("activity log and notices (PFA-339)", () => {
    const MINUTE = 60 * 1000;
    const spendingOf = (ownerId: string, label: string): ActivityEntry => ({
      ownerId,
      action: ACTIVITY_ACTION.created,
      subject: ACTIVITY_SUBJECT.spending,
      label,
      after: { date: "2026-12-20", label, amount: "23.40", categoryId: null },
    });

    it("logs the first sign-in and later ones with their method, and only the first is a notice", async () => {
      const { service, signInFlow, log, activity } = setup();
      const { token, login, password } = await service.generate({});

      await service.signInWithLink(token);
      jest.setSystemTime(new Date(NOW.getTime() + HOUR));
      await signInFlow.signIn({ ...attempt(login), password });

      expect(log.records.map((record) => [record.action, record.after])).toEqual([
        [ACTIVITY_ACTION.firstSignIn, { method: DEMO_SIGN_IN.link }],
        [ACTIVITY_ACTION.signedIn, { method: DEMO_SIGN_IN.password }],
      ]);
      expect(log.notes.map((notice) => notice.kind)).toEqual([DEMO_NOTICE.firstUse]);
      expect(await activity.unread()).toMatchObject({ count: 1, warning: false });
    });

    it("logs a sign-in's top-up as nothing: sample data is never activity", async () => {
      const { service, log, demos } = setup();
      const { token } = await service.generate({});
      await service.signInWithLink(token);

      expect(demos.topUps).toHaveLength(1);
      expect(log.records.every((record) => record.subject === ACTIVITY_SUBJECT.account)).toBe(true);
    });

    it("counts a wrong password and an expired link on the account, without who tried", async () => {
      const { service, signInFlow, log, activity } = setup();
      const { token, login } = await service.generate({ lifetimeHours: 1 });
      await expect(signInFlow.signIn({ ...attempt(login), password: "wrong" })).rejects.toBeInstanceOf(
        InvalidCredentials,
      );
      await service.signInWithLink(token);
      jest.setSystemTime(new Date(NOW.getTime() + 2 * HOUR));
      await expect(service.signInWithLink(token)).rejects.toBeInstanceOf(InvalidDemoLink);

      const refused = log.records.filter((record) => record.action === ACTIVITY_ACTION.signInRefused);
      expect(refused.map((record) => record.after)).toEqual([
        { method: DEMO_SIGN_IN.password },
        { method: DEMO_SIGN_IN.link },
      ]);
      expect((await activity.unread()).warning).toBe(true);
    });

    it("never logs an unknown token, which names no account", async () => {
      const { service, log } = setup();
      await service.generate({});
      await expect(service.signInWithLink("token-999")).rejects.toBeInstanceOf(InvalidDemoLink);
      expect(log.records).toEqual([]);
    });

    it("keeps a demo account's writes with their values, and nothing about the visitor", async () => {
      const { service, log, activity, demos } = setup();
      const { account } = await service.generate({});
      const userId = await userIdOf(demos, account.id);

      await activity.record(spendingOf(userId, "Lunch"));

      expect(log.records).toHaveLength(1);
      expect(Object.keys(log.records[0]).sort()).toEqual(
        ["action", "after", "at", "before", "demoAccountId", "id", "label", "subject"].sort(),
      );
      expect(log.records[0]).toMatchObject({ demoAccountId: account.id, label: "Lunch", before: null });
      expect(JSON.stringify(log.records)).not.toMatch(/ip|agent|browser|203\.0\.113/i);
    });

    it("keeps nothing for a normal account or the admin", async () => {
      const { service, log, activity } = setup();
      await service.generate({});

      await activity.record(spendingOf(admin.snapshot().id, "Rent"));
      await activity.record(spendingOf("someone-else", "Rent"));

      expect(log.records).toEqual([]);
      expect(log.notes).toEqual([]);
    });

    it("groups a burst of actions into one notice, and opens another after 15 quiet minutes", async () => {
      const { service, log, activity, demos } = setup();
      const { account } = await service.generate({});
      const userId = await userIdOf(demos, account.id);

      await activity.record(spendingOf(userId, "A"));
      jest.setSystemTime(new Date(NOW.getTime() + 10 * MINUTE));
      await activity.record({ ...spendingOf(userId, "B"), action: ACTIVITY_ACTION.deleted });
      jest.setSystemTime(new Date(NOW.getTime() + 26 * MINUTE));
      await activity.record(spendingOf(userId, "C"));
      await activity.record(spendingOf(userId, "D"));

      expect(log.notes.map((notice) => notice.summary)).toEqual([
        { "created.spending": 1, "deleted.spending": 1 },
        { "created.spending": 2 },
      ]);
      expect(await activity.unread()).toMatchObject({ count: 2, warning: false });

      await activity.markRead([log.notes[0].id]);
      expect((await activity.unread()).count).toBe(1);
      await activity.markRead(null);
      expect((await activity.unread()).count).toBe(0);
    });

    it("reopens a read burst when a new action joins it, and flags an image", async () => {
      const { service, log, activity, demos } = setup();
      const { account } = await service.generate({});
      const userId = await userIdOf(demos, account.id);

      await activity.record(spendingOf(userId, "A"));
      await activity.markRead(null);
      await activity.record({
        ownerId: userId,
        action: ACTIVITY_ACTION.imageUploaded,
        subject: ACTIVITY_SUBJECT.receipt,
        label: null,
        after: { file: "receipt.jpg" },
      });

      expect(log.notes).toHaveLength(1);
      expect(await activity.unread()).toMatchObject({ count: 1, warning: true });
    });

    it("serves the admin only images the account's log names", async () => {
      const { service, activity, demos } = setup();
      const { account } = await service.generate({});
      const userId = await userIdOf(demos, account.id);
      await activity.record({
        ownerId: userId,
        action: ACTIVITY_ACTION.imageUploaded,
        subject: ACTIVITY_SUBJECT.receipt,
        label: null,
        after: { file: "receipt.jpg" },
      });

      expect(await activity.imageOwner(account.id, "receipt.jpg")).toBe(userId);
      expect(await activity.imageOwner(account.id, "other.jpg")).toBeNull();
      expect((await activity.activity(account.id)).images).toEqual([{ file: "receipt.jpg", at: NOW, label: null }]);
    });
  });

  describe("quota, deletion and unread notices (PFA-348)", () => {
    const MINUTE = 60 * 1000;
    const refusal = (ownerId: string): ActivityEntry => ({
      ownerId,
      action: ACTIVITY_ACTION.quotaRefused,
      subject: ACTIVITY_SUBJECT.spending,
      label: null,
      after: { quota: QUOTA_ACTION.create, item: QUOTA_ITEM.spending, used: 4, max: 4 },
    });
    const created = (ownerId: string): ActivityEntry => ({
      ownerId,
      action: ACTIVITY_ACTION.created,
      subject: ACTIVITY_SUBJECT.spending,
      label: "Lunch",
    });

    it("tells a filled quota once, as a warning, and keeps the burst going", async () => {
      const { service, log, activity, demos } = setup();
      const { account } = await service.generate({});
      const userId = await userIdOf(demos, account.id);

      await activity.record(created(userId));
      await activity.record(refusal(userId));
      jest.setSystemTime(new Date(NOW.getTime() + MINUTE));
      await activity.record(refusal(userId));
      await activity.record(created(userId));

      const quota = log.notes.filter((notice) => notice.kind === DEMO_NOTICE.quotaFull);
      expect(quota.map((notice) => notice.summary)).toEqual([{ "create.spending": 4 }]);
      const bursts = log.notes.filter((notice) => notice.kind === DEMO_NOTICE.activity);
      expect(bursts).toHaveLength(1);
      expect(bursts[0].summary).toEqual({ "created.spending": 2, "quotaRefused.spending": 2 });
      expect((await activity.notices()).find((notice) => notice.kind === DEMO_NOTICE.quotaFull)?.warning).toBe(true);
    });

    it("tells each quota of its own, and nothing for a refusal without its quota", async () => {
      const { service, log, activity, demos } = setup();
      const { account } = await service.generate({});
      const userId = await userIdOf(demos, account.id);

      await activity.record(refusal(userId));
      await activity.record({
        ...refusal(userId),
        after: { quota: QUOTA_ACTION.image, item: QUOTA_ITEM.receipt, used: 3, max: 3 },
      });
      await activity.record({ ...refusal(userId), after: { item: QUOTA_ITEM.spending } });

      expect(
        log.notes.filter((notice) => notice.kind === DEMO_NOTICE.quotaFull).map((notice) => notice.summary),
      ).toEqual([{ "create.spending": 4 }, { "image.receipt": 3 }]);
    });

    it("tells an automatic deletion once, the day before, and again if the date moves", async () => {
      const { service, log, activity } = setup();
      const { account, token } = await service.generate({ lifetimeHours: 48 });
      await service.signInWithLink(token);
      const notices = () => log.notes.filter((notice) => notice.kind === DEMO_NOTICE.deleteSoon);

      expect(await activity.warnDeletions(new Date(NOW.getTime() + 23 * HOUR))).toBe(0);
      expect(await activity.warnDeletions(new Date(NOW.getTime() + 24 * HOUR))).toBe(1);
      expect(await activity.warnDeletions(new Date(NOW.getTime() + 30 * HOUR))).toBe(0);
      expect(notices().map((notice) => notice.summary)).toEqual([{ deletesAt: NOW.getTime() + 48 * HOUR }]);

      await service.update(account.id, { lifetimeHours: 50 });
      expect(await activity.warnDeletions(new Date(NOW.getTime() + 30 * HOUR))).toBe(1);
      expect(notices()).toHaveLength(2);
    });

    it("tells no deletion for an unused link, nor for an account past its end or deleted", async () => {
      const { service, activity } = setup();
      await service.generate({ lifetimeHours: 1 });
      const used = await service.generate({ lifetimeHours: 1 });
      await service.signInWithLink(used.token);
      const removed = await service.generate({ lifetimeHours: 1 });
      await service.signInWithLink(removed.token);
      await service.remove(removed.account.id);

      expect(await activity.warnDeletions(new Date(NOW.getTime() + 2 * HOUR))).toBe(0);
      expect(await activity.warnDeletions(NOW)).toBe(1);
    });

    it("hands the toast the newest unread notice, and flags each account with one unread", async () => {
      const { service, activity, demos } = setup();
      const first = await service.generate({ label: "Acme" });
      const second = await service.generate({ label: "Globex" });
      await service.signInWithLink(first.token);
      jest.setSystemTime(new Date(NOW.getTime() + MINUTE));
      await activity.record(created(await userIdOf(demos, first.account.id)));

      const unread = await activity.unread();
      expect(unread.count).toBe(2);
      expect(unread.latest).toMatchObject({
        demoAccountId: first.account.id,
        label: "Acme",
        kind: DEMO_NOTICE.activity,
      });

      const unreadOf = async () => new Map((await service.list()).map((row) => [row.id, row.unread]));
      expect(await unreadOf()).toEqual(
        new Map([
          [first.account.id, true],
          [second.account.id, false],
        ]),
      );
      await activity.markRead(null);
      expect((await activity.unread()).latest).toBeNull();
      expect([...(await unreadOf()).values()]).toEqual([false, false]);
    });
  });
});

/** The demo account's user ID, as only the repository knows it. */
async function userIdOf(demos: InMemoryDemoAccountRepository, demoAccountId: string): Promise<string> {
  const userId = (await demos.byId(demoAccountId))?.userId;
  if (!userId) throw new Error("no such demo account");
  return userId;
}
