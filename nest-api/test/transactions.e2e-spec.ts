import { randomUUID } from "node:crypto";
import { CategoriesService } from "@contexts/budget-planning/application/categories.service";
import { PrismaCategoryRepository } from "@contexts/budget-planning/infrastructure/prisma-category.repository";
import { NoCategoryQuota } from "@contexts/budget-planning/infrastructure/testing/no-category-quota";
import { PrismaService } from "@db/prisma.service";
import { PrismaUnitOfWork } from "@db/prisma-unit-of-work";
import { Prisma } from "@generated/prisma/client";
import { RecordingActivityLog } from "@shared-kernel/testing/recording-activity-log";
import { TransactionAborted } from "@shared-kernel/transaction-aborted";
import type { PinoLogger } from "nestjs-pino";

/**
 * Transactions against a real MySQL/MariaDB (PFA-341) — what a mock cannot show: that a rollback
 * really leaves the tables as they were, and that `FOR UPDATE` really makes two requests take turns.
 *
 * Runs only when `TEST_DATABASE_URL` names a database with PFA's schema applied (`prisma migrate
 * deploy`); skipped otherwise, so `pnpm test:e2e` on a machine without one stays green. No Nest app,
 * no Redis: the unit of work and the repositories are built by hand. Every row it writes belongs to
 * a throwaway user, deleted at the end.
 *
 *   TEST_DATABASE_URL=mysql://user:pass@host:3306/pfa_test \
 *     NODE_OPTIONS=--experimental-vm-modules pnpm exec jest --config ./test/jest-e2e.json transactions
 */
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const describeWithDatabase = TEST_DATABASE_URL ? describe : describe.skip;

/** How long a transaction holds its lock in the concurrency tests: long enough to overlap. */
const HOLD_MS = 300;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describeWithDatabase("transactions against a real database (PFA-341)", () => {
  let prisma: PrismaService;
  let uow: PrismaUnitOfWork;
  const logger = { warn: jest.fn(), error: jest.fn() };
  const userId = randomUUID();

  const categoryNamed = (name: string) => prisma.categories.findMany({ where: { userID: userId, name } });

  beforeAll(async () => {
    process.env.DATABASE_URL = TEST_DATABASE_URL;
    prisma = new PrismaService();
    await prisma.$connect();
    uow = new PrismaUnitOfWork(prisma, logger as never as PinoLogger);
    await prisma.users.create({
      data: {
        ID: userId,
        name: "tx-test",
        password: "-",
        email: `tx-${userId}@test.invalid`,
        baseCurrency: "EUR",
      },
    });
  });

  afterAll(async () => {
    const owned = { userID: userId };
    await prisma.spendings.deleteMany({ where: owned });
    await prisma.categories.deleteMany({ where: owned });
    await prisma.dashboards.deleteMany({ where: owned });
    await prisma.users.deleteMany({ where: { ID: userId } });
    await prisma.$disconnect();
  });

  beforeEach(() => {
    logger.warn.mockClear();
    logger.error.mockClear();
  });

  it("commits every write of a successful unit of work", async () => {
    const categoryId = randomUUID();
    const spendingId = randomUUID();

    await uow.run(async () => {
      await uow.db.categories.create({ data: { ID: categoryId, userID: userId, name: "tx-ok", color: "#000" } });
      await uow.db.spendings.create({
        data: {
          ID: spendingId,
          userID: userId,
          date: new Date("2026-12-01"),
          itemType: "spending",
          label: "tx-ok",
          amount: "12.50",
          categoryID: categoryId,
        },
      });
    });

    await expect(prisma.categories.count({ where: { ID: categoryId } })).resolves.toBe(1);
    await expect(prisma.spendings.count({ where: { ID: spendingId } })).resolves.toBe(1);
  });

  it("leaves the database unchanged when the work throws half-way", async () => {
    const failing = uow.run(async () => {
      await uow.db.categories.create({ data: { ID: randomUUID(), userID: userId, name: "tx-thrown", color: "#000" } });
      throw new Error("the second step failed");
    });

    await expect(failing).rejects.toThrow("the second step failed");
    await expect(categoryNamed("tx-thrown")).resolves.toEqual([]);
  });

  it("leaves the database unchanged when the database refuses a later step, and says TRANSACTION_ABORTED", async () => {
    const failing = uow.run(async () => {
      await uow.db.categories.create({ data: { ID: randomUUID(), userID: userId, name: "tx-refused", color: "#000" } });
      // A foreign key to a category that does not exist: the database says no (P2003).
      await uow.db.spendings.create({
        data: {
          ID: randomUUID(),
          userID: userId,
          date: new Date("2026-12-01"),
          itemType: "spending",
          label: "tx-refused",
          amount: "1.00",
          categoryID: randomUUID(),
        },
      });
    });

    await expect(failing).rejects.toBeInstanceOf(TransactionAborted);
    await expect(categoryNamed("tx-refused")).resolves.toEqual([]);
    expect(logger.error).toHaveBeenCalledTimes(1);
  });

  describe("two read-then-write requests on the same row", () => {
    const budgetId = randomUUID();

    beforeAll(async () => {
      await prisma.dashboards.create({
        data: {
          ID: budgetId,
          userID: userId,
          dateFrom: new Date("2026-12-01"),
          dateTo: new Date("2026-12-31"),
          initialAmount: "0",
        },
      });
    });

    beforeEach(async () => {
      await prisma.dashboards.update({ where: { ID: budgetId }, data: { initialAmount: "0" } });
    });

    const amount = async () =>
      Number((await prisma.dashboards.findUniqueOrThrow({ where: { ID: budgetId } })).initialAmount);

    /** Reads the amount, waits, writes it back plus 10 — the shape of every "count, then create". */
    const addTen = (locking: boolean) =>
      uow.run(async () => {
        if (locking) await uow.lock(Prisma.sql`SELECT ID FROM Dashboards WHERE ID = ${budgetId} FOR UPDATE`);
        const read = await uow.db.dashboards.findUniqueOrThrow({ where: { ID: budgetId } });
        await pause(HOLD_MS);
        await uow.db.dashboards.update({
          where: { ID: budgetId },
          data: { initialAmount: (Number(read.initialAmount) + 10).toFixed(2) },
        });
      });

    it("lose one update without a lock: both read 0 and both write 10", async () => {
      await Promise.all([addTen(false), addTen(false)]);
      await expect(amount()).resolves.toBe(10);
    });

    it("take turns with SELECT … FOR UPDATE: the second reads what the first committed", async () => {
      await Promise.all([addTen(true), addTen(true)]);
      await expect(amount()).resolves.toBe(20);
    });
  });

  it("retries the deadlock victim once, and both transactions end up committed", async () => {
    const [a, b] = [randomUUID(), randomUUID()];
    for (const ID of [a, b]) {
      await prisma.categories.create({ data: { ID, userID: userId, name: "tx-lock", color: "#000" } });
    }
    const lockBoth = (first: string, second: string) =>
      uow.run(async () => {
        await uow.lock(Prisma.sql`SELECT ID FROM Categories WHERE ID = ${first} FOR UPDATE`);
        await pause(HOLD_MS);
        await uow.lock(Prisma.sql`SELECT ID FROM Categories WHERE ID = ${second} FOR UPDATE`);
        await uow.db.categories.update({ where: { ID: first }, data: { color: "#fff" } });
      });

    // Opposite orders: each holds the row the other waits for. InnoDB kills one (1213).
    await expect(Promise.all([lockBoth(a, b), lockBoth(b, a)])).resolves.toBeDefined();
    expect(logger.warn).toHaveBeenCalledTimes(1);
    await expect(prisma.categories.count({ where: { ID: { in: [a, b] }, color: "#fff" } })).resolves.toBe(2);
  });

  it("creates a category typed in two tabs at once only once", async () => {
    const categories = new CategoriesService(
      new PrismaCategoryRepository(uow),
      uow,
      new NoCategoryQuota(),
      new RecordingActivityLog(),
    );
    const typed = { name: "tx-twice", color: "#000" };

    const [first, second] = await Promise.all([
      categories.findOrCreate(typed, userId),
      categories.findOrCreate(typed, userId),
    ]);

    expect(first).toBe(second);
    await expect(categoryNamed("tx-twice")).resolves.toHaveLength(1);
  });
});
