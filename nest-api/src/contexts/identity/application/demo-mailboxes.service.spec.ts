import { DemoAccountsService } from "@contexts/identity/application/demo-accounts.service";
import { DemoActivityService } from "@contexts/identity/application/demo-activity.service";
import { DemoMailboxesService } from "@contexts/identity/application/demo-mailboxes.service";
import { DEMO_STATUS, DemoAccount } from "@contexts/identity/domain/demo-account";
import { MAILBOX_LANGUAGE, MAILBOX_MAX_LIFE_MS } from "@contexts/identity/domain/demo-mailbox";
import { DemoMailboxUnavailable, UnknownDemoAccount } from "@contexts/identity/domain/identity-errors";
import type { AccountFiles } from "@contexts/identity/domain/ports/account-files";
import type { PasswordHasher } from "@contexts/identity/domain/ports/password-hasher";
import type { SessionRegistry } from "@contexts/identity/domain/ports/session-registry";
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

const NOW = new Date("2026-12-20T10:00:00Z");
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const FURTHEST = new Date(NOW.getTime() + MAILBOX_MAX_LIFE_MS);

const setup = (host = new FakeMailboxHost()) => {
  const accounts = new InMemoryAccountRepository([]);
  const demos = new InMemoryDemoAccountRepository(accounts);
  const secrets = new SequentialDemoSecrets();
  const mailer = new RecordingWelcomeMailer();
  const mailboxes = new DemoMailboxesService(accounts, demos, secrets, host, mailer);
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
  const kept = (id: string) => demos.rows.find((row) => row.id === id)?.snapshot().mailbox;
  return { demos, host, mailer, mailboxes, service, kept };
};

/** Lets what runs in the background finish. */
const background = () => new Promise((resolve) => setImmediate(resolve));
const later = (ms: number) => new Date(NOW.getTime() + ms);
const viewOf = (id: string) => {
  const { address, url, password } = mailboxOf(id);
  return { address, url, password };
};

/** PFA-351 — a demo account comes with its mailbox, which never gets in its way. */
describe("DemoMailboxesService", () => {
  let logged: jest.SpyInstance;

  beforeEach(() => {
    jest.useFakeTimers({ now: NOW, doNotFake: ["nextTick", "setImmediate"] });
    logged = jest.spyOn(Logger.prototype, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    jest.useRealTimers();
    logged.mockRestore();
  });

  describe("creation", () => {
    it("gives the mailbox with the account, and keeps its secrets sealed", async () => {
      const { service, host, kept } = setup();
      const { account, mailbox } = await service.generate({ label: "Acme", recipientName: "Ada" });

      expect(mailbox).toEqual(viewOf(account.id));
      expect(host.requests).toEqual([
        { externalId: account.id, label: "Acme", language: MAILBOX_LANGUAGE.fr, endsAt: FURTHEST },
      ]);
      expect(kept(account.id)).toMatchObject({
        linkCipher: `sealed:${mailbox?.url}`,
        passwordCipher: `sealed:${mailbox?.password}`,
      });
      expect((await service.list())[0].mailbox).toEqual(mailbox);
      expect(account).not.toHaveProperty("mailbox");
    });

    it("sends the welcome email once, with the demo link", async () => {
      const { service, mailer } = setup();
      const { account, token } = await service.generate({ lifetimeHours: 48 });
      await service.requestMailbox(account.id);
      await background();
      expect(mailer.sent).toEqual([
        {
          demoAccountId: account.id,
          to: mailboxOf(account.id).address,
          path: `/demo/${token}`,
          lifetimeHours: 48,
          language: MAILBOX_LANGUAGE.fr,
        },
      ]);
    });

    it("succeeds without a mailbox when the host is silent, and gets it when asked again", async () => {
      const { service, host, mailer } = setup(new FakeMailboxHost(true, true));
      const { account, mailbox } = await service.generate({});
      expect(mailbox).toBeNull();
      expect((await service.list())[0]).toMatchObject({ status: DEMO_STATUS.pending, mailbox: null });
      await expect(service.requestMailbox(account.id)).rejects.toBeInstanceOf(DemoMailboxUnavailable);

      host.silent = false;
      expect(await service.requestMailbox(account.id)).toEqual(viewOf(account.id));
      await background();
      expect(mailer.sent).toHaveLength(1);
    });

    it("succeeds when the mailbox cannot be kept, and logs none of it", async () => {
      const { service, demos } = setup();
      jest.spyOn(demos, "keepMailbox").mockRejectedValue(new Error("refused: secret@mail.test"));
      expect((await service.generate({})).mailbox).toBeNull();
      expect(logged).toHaveBeenCalledTimes(1);
      expect(JSON.stringify(logged.mock.calls)).not.toContain("mail.test");
    });

    it("gives no mailbox to an unknown or deleted account", async () => {
      const { service, host } = setup(new FakeMailboxHost(true, true));
      const { account } = await service.generate({});
      await service.remove(account.id);
      host.silent = false;
      for (const id of ["nope", account.id]) {
        await expect(service.requestMailbox(id)).rejects.toBeInstanceOf(UnknownDemoAccount);
      }
    });
  });

  describe("not connected", () => {
    it("behaves as before, without a word about a mailbox", async () => {
      const { service, mailboxes, host, kept } = setup(new FakeMailboxHost(false));
      const generated = await service.generate({});
      await service.signInWithLink(generated.token);
      await mailboxes.repair(NOW);
      expect(generated).not.toHaveProperty("mailbox");
      expect((await service.list())[0]).not.toHaveProperty("mailbox");
      await service.remove(generated.account.id);
      expect(kept(generated.account.id)).toBeNull();
      expect([host.requests, host.removed]).toEqual([[], []]);
    });

    it("lets an account made before the connection have its mailbox", async () => {
      const { service, host } = setup(new FakeMailboxHost(false));
      const { account } = await service.generate({});
      host.connected = true;
      expect((await service.list())[0].mailbox).toBeNull();
      expect(await service.requestMailbox(account.id)).toEqual(viewOf(account.id));
    });
  });

  describe("end", () => {
    const ends = (host: FakeMailboxHost) => host.requests.map(({ endsAt }) => endsAt);

    it("follows the first sign-in, then an edited lifetime; later sign-ins send nothing", async () => {
      const { service, host, kept } = setup();
      const { account, token } = await service.generate({ lifetimeHours: 24 });
      await service.signInWithLink(token);
      await background();
      await service.signInWithLink(token);
      await service.update(account.id, { lifetimeHours: 25 });
      await background();
      await service.update(account.id, { notes: "sent" });
      await background();

      expect(ends(host)).toEqual([FURTHEST, later(24 * HOUR), later(25 * HOUR)]);
      expect(kept(account.id)?.endsAt).toEqual(later(25 * HOUR));
    });

    it("never makes a sign-in wait", async () => {
      const { service, host } = setup();
      const { token } = await service.generate({});
      host.meanwhile = () => new Promise(() => {});
      await expect(service.signInWithLink(token)).resolves.toBeDefined();
    });

    it("is repaired by the job when the host was silent, once", async () => {
      const { service, host, mailboxes, mailer, kept } = setup();
      const { account, token } = await service.generate({ lifetimeHours: 24 });
      host.silent = true;
      await service.signInWithLink(token);
      await background();
      expect(kept(account.id)?.endsAt).toEqual(FURTHEST);

      host.silent = false;
      await mailboxes.repair(NOW);
      await mailboxes.repair(NOW);
      expect(kept(account.id)?.endsAt).toEqual(later(24 * HOUR));
      expect(host.requests).toHaveLength(3);
      expect(mailer.sent).toHaveLength(1);
    });

    it("moves on once a day for an unused link, which never expires", async () => {
      const { service, host, mailboxes } = setup();
      await service.generate({});
      jest.setSystemTime(later(DAY - HOUR));
      await mailboxes.repair(new Date());
      expect(host.requests).toHaveLength(1);
      jest.setSystemTime(later(DAY));
      await mailboxes.repair(new Date());
      expect(ends(host)).toEqual([FURTHEST, new Date(FURTHEST.getTime() + DAY)]);
    });

    it("leaves an account without a mailbox alone", async () => {
      const { service, host, mailboxes } = setup(new FakeMailboxHost(true, true));
      await service.generate({});
      await mailboxes.repair(NOW);
      expect(host.requests).toHaveLength(1);
    });
  });

  describe("deletion", () => {
    it("deletes the mailbox, by hand and at the end of life", async () => {
      const { service, host, kept } = setup();
      const byHand = await service.generate({});
      const expired = await service.generate({ lifetimeHours: 1 });
      await service.signInWithLink(expired.token);
      await background();
      await service.remove(byHand.account.id);
      expect(await service.removeExpired(later(2 * HOUR))).toEqual({ deleted: 1, failed: [] });

      const ids = [byHand.account.id, expired.account.id];
      expect(host.removed).toEqual(ids.map((id) => mailboxOf(id).id));
      expect(ids.map(kept)).toEqual([null, null]);
    });

    it("goes through when the host is silent, keeps the id only, and the job tries again", async () => {
      const { service, host, mailboxes, kept } = setup();
      const { account } = await service.generate({});
      host.silent = true;
      expect(await service.remove(account.id)).toMatchObject({ status: DEMO_STATUS.deleted });
      const { id } = mailboxOf(account.id);
      expect(kept(account.id)).toEqual({
        id,
        address: null,
        login: null,
        linkCipher: null,
        passwordCipher: null,
        endsAt: null,
      });

      host.silent = false;
      await mailboxes.repair(NOW);
      await mailboxes.repair(NOW);
      expect(host.removed).toEqual([id]);
      expect(kept(account.id)).toBeNull();
    });

    it("deletes a mailbox that arrives after its account was deleted", async () => {
      const { service, host, demos, mailer, kept } = setup();
      host.meanwhile = () => demos.erase(demos.rows[0].id, NOW);
      const { account, mailbox } = await service.generate({});
      await background();
      expect(mailbox).toBeNull();
      expect(host.removed).toEqual([mailboxOf(account.id).id]);
      expect(kept(account.id)).toBeNull();
      expect(mailer.sent).toEqual([]);
    });

    it("never asks for an account whose row points at a user that is not a demo one", async () => {
      const { service, host, demos, mailboxes } = setup(new FakeMailboxHost(true, true));
      const { account } = await service.generate({});
      demos.rows[0] = DemoAccount.restore({ ...demos.rows[0].snapshot(), userId: "someone-else" });
      expect(await mailboxes.obtain(account.id)).toBeNull();
      expect(host.requests).toHaveLength(1);
    });
  });
});
