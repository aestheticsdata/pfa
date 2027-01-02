import { DemoAccountsService } from "@contexts/identity/application/demo-accounts.service";
import { DemoActivityService } from "@contexts/identity/application/demo-activity.service";
import { DemoMailboxesService } from "@contexts/identity/application/demo-mailboxes.service";
import { KeepsakeNewsService } from "@contexts/identity/application/keepsake-news.service";
import { Account } from "@contexts/identity/domain/account";
import { DemoAccount } from "@contexts/identity/domain/demo-account";
import type { KeepsakeOutcome } from "@contexts/identity/domain/interfaces/keepsakeTypes";
import { KEEPSAKE_OUTCOME } from "@contexts/identity/domain/keepsake";
import type { AccountFiles } from "@contexts/identity/domain/ports/account-files";
import type { PasswordHasher } from "@contexts/identity/domain/ports/password-hasher";
import type { SessionRegistry } from "@contexts/identity/domain/ports/session-registry";
import { ROLE } from "@contexts/identity/domain/role";
import { FakeKeepsake } from "@contexts/identity/infrastructure/testing/fake-keepsake";
import {
  FakeMailboxHost,
  mailboxOf,
  RecordingWelcomeMailer,
} from "@contexts/identity/infrastructure/testing/fake-mailboxes";
import { InMemoryAccountRepository } from "@contexts/identity/infrastructure/testing/in-memory-accounts";
import {
  InMemoryDemoAccountRepository,
  SequentialDemoSecrets,
} from "@contexts/identity/infrastructure/testing/in-memory-demo-accounts";
import { InMemoryDemoActivityRepository } from "@contexts/identity/infrastructure/testing/in-memory-demo-activity";
import { InMemoryDemoQuotaLedger } from "@contexts/identity/infrastructure/testing/in-memory-demo-quota-ledger";
import { Logger } from "@nestjs/common";
import type { PinoLogger } from "nestjs-pino";

const NOW = new Date("2027-01-10T10:00:00Z");
const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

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

const setup = (host = new FakeMailboxHost()) => {
  const accounts = new InMemoryAccountRepository([admin]);
  const demos = new InMemoryDemoAccountRepository(accounts);
  const secrets = new SequentialDemoSecrets();
  const mailboxes = new DemoMailboxesService(accounts, demos, secrets, host, new RecordingWelcomeMailer());
  const service = new DemoAccountsService(
    accounts,
    demos,
    secrets,
    { hash: async (password: string) => `hash:${password}` } as PasswordHasher,
    new InMemoryDemoQuotaLedger(() => true),
    { revokeAll: async () => {} } as unknown as SessionRegistry,
    { removeAll: async () => {} } as AccountFiles,
    new DemoActivityService(demos, new InMemoryDemoActivityRepository(), {
      error: jest.fn(),
    } as unknown as PinoLogger),
    mailboxes,
  );
  const keepsake = new FakeKeepsake();
  const restart = () => new KeepsakeNewsService(accounts, demos, secrets, keepsake);
  return { demos, service, mailboxes, keepsake, news: restart(), restart };
};

const pass = (ms: number) => jest.setSystemTime(Date.now() + ms);
const answering = (outcome: KeepsakeOutcome, retryAfterMs: number | null = null) => ({ outcome, retryAfterMs });

/** PFA-358 — Keepsake hears of each demo account, without anybody waiting for it. */
describe("KeepsakeNewsService", () => {
  let logged: jest.SpyInstance;

  beforeEach(() => {
    jest.useFakeTimers({ now: NOW, doNotFake: ["nextTick", "setImmediate"] });
    logged = jest.spyOn(Logger.prototype, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    jest.useRealTimers();
    logged.mockRestore();
  });

  it("tells a new account once, with all that opens it", async () => {
    const { service, keepsake, news } = setup();
    const { account, login, password, token } = await service.generate({ label: "Acme" });
    const mailbox = mailboxOf(account.id);
    await news.sendWaiting();
    await news.sendWaiting();
    expect(keepsake.told).toEqual([
      {
        externalId: account.id,
        happenedAt: expect.any(Date),
        name: "Acme",
        signIn: login,
        createdAt: NOW,
        endsAt: null,
        secrets: {
          password,
          linkPath: `/demo/${token}`,
          mailboxAddress: mailbox.address,
          mailboxLink: mailbox.url,
          mailboxPassword: mailbox.password,
        },
      },
    ]);
  });

  it("says that there is no mailbox, and leaves out the password that PFA does not know", async () => {
    const { demos, service, keepsake, news } = setup(new FakeMailboxHost(false));
    await service.generate({ recipientName: "Ada" });
    demos.rows[0] = DemoAccount.restore({ ...demos.rows[0].snapshot(), passwordCipher: null });
    await news.sendWaiting();
    expect(keepsake.told[0].name).toBe("Ada");
    expect(keepsake.told[0].secrets).toMatchObject({ mailboxAddress: null, mailboxLink: null, mailboxPassword: null });
    expect(keepsake.told[0].secrets.password).toBeUndefined();
  });

  it("tells each change of an account, with a later moment each time", async () => {
    const { service, mailboxes, keepsake, news } = setup(new FakeMailboxHost(true, true));
    const { account, token } = await service.generate({});
    await news.sendWaiting();
    await service.update(account.id, { lifetimeHours: 24 });
    await news.sendWaiting();
    await service.signInWithLink(token);
    await news.sendWaiting();
    const { password } = await service.newPassword(account.id);
    await news.sendWaiting();

    expect(keepsake.told.map(({ endsAt }) => endsAt)).toEqual([
      null,
      null,
      ...Array(2).fill(new Date(+NOW + 24 * HOUR)),
    ]);
    expect(keepsake.told[3].secrets.password).toBe(password);
    const moments = keepsake.told.map(({ happenedAt }) => happenedAt.getTime());
    expect(moments).toEqual([...new Set(moments)].sort((a, b) => a - b));
    // Nothing of these changes an account: another sign-in, and a mailbox whose end is sent again.
    await service.signInWithLink(token);
    await mailboxes.repair(new Date());
    await news.sendWaiting();
    expect(keepsake.told).toHaveLength(4);
  });

  it("tells a mailbox that came later, once", async () => {
    const host = new FakeMailboxHost(true, true);
    const { service, keepsake, news } = setup(host);
    const { account } = await service.generate({});
    await news.sendWaiting();
    host.silent = false;
    for (let times = 0; times < 2; times++) {
      await service.requestMailbox(account.id);
      await news.sendWaiting();
    }
    expect(keepsake.told.map(({ secrets }) => secrets.mailboxAddress)).toEqual([null, mailboxOf(account.id).address]);
  });

  it("tells a deletion, by hand or at the end of the lifetime, and nothing else of the account", async () => {
    const { service, keepsake, news } = setup();
    const byHand = await service.generate({});
    const atItsEnd = await service.generate({ lifetimeHours: 1 });
    await service.signInWithLink(atItsEnd.token);
    pass(HOUR);
    await service.remove(byHand.account.id);
    await service.removeExpired(new Date());
    await news.sendWaiting();
    expect(keepsake.told).toEqual([]);
    expect(keepsake.deletions).toEqual(
      [byHand, atItsEnd].map(({ account }) => ({ externalId: account.id, happenedAt: new Date() })),
    );
  });

  it("sends again with the same moment, waiting longer each time, and at once after a restart", async () => {
    const { service, keepsake, news, restart } = setup();
    await service.generate({});
    keepsake.answer = answering(KEEPSAKE_OUTCOME.later);
    await news.sendWaiting();
    for (const wait of [15 * SECOND, 30 * SECOND, MINUTE]) {
      const before = keepsake.told.length;
      pass(wait - 1);
      await news.sendWaiting();
      expect(keepsake.told).toHaveLength(before);
      pass(1);
      await news.sendWaiting();
      expect(keepsake.told).toHaveLength(before + 1);
    }
    for (let days = 0; days < 3; days++) {
      pass(24 * HOUR);
      await news.sendWaiting();
    }
    keepsake.answer = answering(KEEPSAKE_OUTCOME.taken);
    await restart().sendWaiting();
    expect(keepsake.told).toHaveLength(8);
    expect(new Set(keepsake.told.map(({ happenedAt }) => happenedAt.getTime())).size).toBe(1);
  });

  it("does not make a new change wait for the one before, nor one account for another", async () => {
    const { service, keepsake, news } = setup();
    const { account } = await service.generate({});
    keepsake.answer = answering(KEEPSAKE_OUTCOME.later);
    await news.sendWaiting();
    keepsake.answer = answering(KEEPSAKE_OUTCOME.taken);
    const other = await service.generate({});
    await news.sendWaiting();
    expect(keepsake.told.at(-1)?.externalId).toBe(other.account.id);
    await service.update(account.id, { label: "Moved" });
    await news.sendWaiting();
    expect(keepsake.told.at(-1)?.name).toBe("Moved");
  });

  it("gives up news that Keepsake finds wrong, says so, and tells the next change", async () => {
    const { service, keepsake, news } = setup();
    const { account } = await service.generate({ label: "Hidden name" });
    keepsake.answer = answering(KEEPSAKE_OUTCOME.wrongNews);
    await news.sendWaiting();
    pass(24 * HOUR);
    await news.sendWaiting();
    expect(keepsake.told).toHaveLength(1);
    expect(logged).toHaveBeenCalledTimes(1);
    expect(String(logged.mock.calls[0])).not.toContain("Hidden name");
    await service.update(account.id, {});
    await news.sendWaiting();
    expect(keepsake.told).toHaveLength(2);
  });

  it("waits an hour for a refused key, or a sign of life that is taken", async () => {
    const { service, keepsake, news } = setup();
    await service.generate({});
    await service.generate({});
    keepsake.answer = answering(KEEPSAKE_OUTCOME.wrongKey);
    await news.sendWaiting();
    pass(HOUR - 1);
    await news.sendWaiting();
    // The second account was not even tried: the key is the same.
    expect(keepsake.told).toHaveLength(1);
    pass(1);
    await news.sendWaiting();
    expect(keepsake.told).toHaveLength(2);
    keepsake.answer = answering(KEEPSAKE_OUTCOME.later);
    expect(await news.signOfLife()).toBe(false);
    await news.sendWaiting();
    expect(keepsake.told).toHaveLength(2);
    keepsake.answer = answering(KEEPSAKE_OUTCOME.taken);
    expect(await news.signOfLife()).toBe(true);
    await news.sendWaiting();
    expect(keepsake.told).toHaveLength(4);
  });

  it("waits as long as Keepsake asks", async () => {
    const { service, keepsake, news } = setup();
    await service.generate({});
    keepsake.answer = answering(KEEPSAKE_OUTCOME.tooMany, 90 * SECOND);
    await news.sendWaiting();
    keepsake.answer = answering(KEEPSAKE_OUTCOME.taken);
    pass(90 * SECOND - 1);
    await news.sendWaiting();
    expect(keepsake.told).toHaveLength(1);
    pass(1);
    await news.sendWaiting();
    expect(keepsake.told).toHaveLength(2);
  });

  it("sends the change made while Keepsake was answering", async () => {
    const { service, keepsake, news } = setup();
    const { account } = await service.generate({ label: "Before" });
    keepsake.meanwhile = () => service.update(account.id, { label: "After" });
    await news.sendWaiting();
    keepsake.meanwhile = async () => {};
    await news.sendWaiting();
    await news.sendWaiting();
    expect(keepsake.told.map(({ name }) => name)).toEqual(["Before", "After"]);
  });

  it("gives an account that was there before one moment, the same at each try", async () => {
    const { demos, service, keepsake, news } = setup();
    const { account } = await service.generate({});
    demos.waiting.set(account.id, null);
    keepsake.answer = answering(KEEPSAKE_OUTCOME.later);
    pass(HOUR);
    const first = new Date();
    await news.sendWaiting();
    pass(HOUR);
    await news.sendWaiting();
    expect(keepsake.told.map(({ happenedAt }) => happenedAt)).toEqual([first, first]);
  });

  it("never tells the admin's own account, whatever a row points at", async () => {
    const { demos, service, keepsake, news } = setup();
    await service.generate({});
    demos.rows[0] = DemoAccount.restore({ ...demos.rows[0].snapshot(), userId: "admin-1" });
    await news.sendWaiting();
    expect([...keepsake.told, ...keepsake.deletions]).toEqual([]);
    expect(demos.waiting.size).toBe(0);
  });
});
