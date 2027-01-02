import { randomUUID } from "node:crypto";
import { Account } from "@contexts/identity/domain/account";
import { DemoAccount } from "@contexts/identity/domain/demo-account";
import { PrismaDemoAccountRepository } from "@contexts/identity/infrastructure/prisma-demo-account.repository";
import { PrismaService } from "@db/prisma.service";
import { PrismaUnitOfWork } from "@db/prisma-unit-of-work";
import type { PinoLogger } from "nestjs-pino";

/**
 * Keepsake's marks against a real MySQL/MariaDB (PFA-358): each change leaves one in its own transaction,
 * with a later moment, and news that was sent never takes off the mark of a change made meanwhile.
 *
 * Runs only when `TEST_DATABASE_URL` names a database with PFA's schema applied, like
 * transactions.e2e-spec.ts (CI's `ci-db` job); skipped otherwise. No Nest app, no Redis.
 */
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const describeWithDatabase = TEST_DATABASE_URL ? describe : describe.skip;

describeWithDatabase("Keepsake's marks against a real database (PFA-358)", () => {
  let prisma: PrismaService;
  let demos: PrismaDemoAccountRepository;
  const logger = { warn: jest.fn(), error: jest.fn() };
  const id = randomUUID();
  const userId = randomUUID();
  const where = { ID: id };

  const waiting = async () => (await demos.waitingNews(new Date())).find(({ demo }) => demo.id === id);
  /** The moment of the news that waits, sent and settled. */
  const settle = async () => {
    const news = await waiting();
    if (!news) throw new Error("no news waits");
    await demos.newsSettled(id, news.changedAt);
    return news.changedAt.getTime();
  };
  const mailbox = (mailboxId: string) => ({
    id: mailboxId,
    address: "a@mail.test",
    login: "a@mail.test",
    linkCipher: "link",
    passwordCipher: "password",
    endsAt: new Date(),
  });

  beforeAll(async () => {
    process.env.DATABASE_URL = TEST_DATABASE_URL;
    prisma = new PrismaService();
    await prisma.$connect();
    demos = new PrismaDemoAccountRepository(prisma, new PrismaUnitOfWork(prisma, logger as never as PinoLogger));
    const now = new Date();
    const account = Account.register(
      { name: "Demo", email: `marks-${userId}@test.invalid`, password: "-", language: "fr", registerDate: now },
      { id: userId, passwordHash: "-", isDemo: true },
    );
    const demo = DemoAccount.create({
      id,
      number: 900_001,
      userId,
      tokenHash: randomUUID(),
      tokenCipher: "sealed",
      passwordCipher: null,
      createdAt: now,
      firstUsedAt: null,
      deletedAt: null,
      mailbox: null,
    });
    await demos.provision(account, { demo: demo.snapshot(), today: now });
  });

  afterAll(async () => {
    await demos.erase(id, new Date());
    await prisma.demoAccounts.deleteMany({ where });
    await prisma.$disconnect();
  });

  it("marks the creation and every change, each later than the one before", async () => {
    const demo = await demos.byId(id);
    if (!demo) throw new Error("no account");
    const moments = [await settle()];
    await expect(waiting()).resolves.toBeUndefined();
    const mailboxId = randomUUID();
    for (const change of [
      () => demos.save(demo),
      () => demos.keepMailbox(id, mailbox(mailboxId)),
      () => demos.setPassword(id, { passwordHash: "-", passwordCipher: "sealed" }),
      () => demos.markFirstUse(id, new Date()),
    ]) {
      await change();
      moments.push(await settle());
    }
    expect(moments).toEqual([...new Set(moments)].sort((a, b) => a - b));

    // The same mailbox again, and another sign-in: nothing new.
    await demos.keepMailbox(id, mailbox(mailboxId));
    await demos.markFirstUse(id, new Date());
    await expect(waiting()).resolves.toBeUndefined();
  });

  it("keeps the mark of a change made while the news was leaving, and of parallel ones", async () => {
    const demo = await demos.byId(id);
    if (!demo) throw new Error("no account");
    await demos.save(demo);
    const sent = await waiting();
    await Promise.all(Array.from({ length: 5 }, () => demos.save(demo)));
    await demos.newsSettled(id, sent?.changedAt ?? new Date());
    expect((await waiting())?.changedAt.getTime()).toBeGreaterThanOrEqual((sent?.changedAt.getTime() ?? 0) + 5);
  });

  it("gives one moment to an account that was there before the marks", async () => {
    await prisma.demoAccounts.update({ where, data: { keepsakePending: true, keepsakeChangedAt: null } });
    const first = await waiting();
    expect(first?.changedAt.getTime()).toBeLessThanOrEqual(Date.now());
    await expect(waiting()).resolves.toEqual(first);
  });

  it("marks a deletion, once", async () => {
    await demos.erase(id, new Date());
    expect((await waiting())?.demo.snapshot().deletedAt).toBeInstanceOf(Date);
    await settle();
    await demos.erase(id, new Date());
    await expect(waiting()).resolves.toBeUndefined();
  });
});
