import { AccountsService } from "@contexts/identity/application/accounts.service";
import { DemoAccountsService } from "@contexts/identity/application/demo-accounts.service";
import { SignInFlowService } from "@contexts/identity/application/sign-in-flow.service";
import { Account } from "@contexts/identity/domain/account";
import {
  DEMO_EMAIL_DOMAIN,
  DEMO_STATUS,
  DemoAccount,
  MAX_LIVE_DEMO_ACCOUNTS,
} from "@contexts/identity/domain/demo-account";
import { QUOTA_ACTION, QUOTA_ITEM, withMax } from "@contexts/identity/domain/demo-quota";
import {
  DemoAccountExpired,
  DemoLimitReached,
  InvalidDemoLink,
  UnknownDemoAccount,
} from "@contexts/identity/domain/identity-errors";
import type { SignInAttempt } from "@contexts/identity/domain/interfaces/identityTypes";
import type { PasswordHasher } from "@contexts/identity/domain/ports/password-hasher";
import { SessionRegistry } from "@contexts/identity/domain/ports/session-registry";
import { SignInThrottle } from "@contexts/identity/domain/ports/sign-in-throttle";
import { ROLE } from "@contexts/identity/domain/role";
import { BcryptPasswordHasher } from "@contexts/identity/infrastructure/identity-adapters";
import { InMemoryAccountRepository } from "@contexts/identity/infrastructure/testing/in-memory-accounts";
import {
  InMemoryDemoAccountRepository,
  SequentialDemoSecrets,
} from "@contexts/identity/infrastructure/testing/in-memory-demo-accounts";
import { InMemoryDemoQuotaLedger } from "@contexts/identity/infrastructure/testing/in-memory-demo-quota-ledger";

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

/** bcrypt at its lowest cost: the stored hash is a real one, and the tests stay fast. */
class FastBcrypt extends BcryptPasswordHasher {
  hash(password: string): Promise<string> {
    return import("bcryptjs").then((bcrypt) => bcrypt.hash(password, 4));
  }
}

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
  const service = new DemoAccountsService(accounts, demos, new SequentialDemoSecrets(), passwords, quotas);
  const signInFlow = new SignInFlowService(
    new AccountsService(accounts, passwords),
    new OpenThrottle(),
    new NoSessions(),
    service,
  );
  return { accounts, demos, service, signInFlow, quotas };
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
});
