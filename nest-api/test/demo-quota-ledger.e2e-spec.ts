import { randomUUID } from "node:crypto";
import { CategoriesService } from "@contexts/budget-planning/application/categories.service";
import { DemoCategoryCreationQuota } from "@contexts/budget-planning/infrastructure/demo-category-creation-quota";
import { PrismaCategoryRepository } from "@contexts/budget-planning/infrastructure/prisma-category.repository";
import { DemoQuotasService } from "@contexts/identity/application/demo-quotas.service";
import { QUOTA_ACTION, QUOTA_ITEM } from "@contexts/identity/domain/demo-quota";
import { DemoQuotaReached } from "@contexts/identity/domain/identity-errors";
import { PrismaDemoQuotaLedger } from "@contexts/identity/infrastructure/prisma-demo-quota-ledger";
import { PrismaService } from "@db/prisma.service";
import { PrismaUnitOfWork } from "@db/prisma-unit-of-work";
import { Prisma } from "@generated/prisma/client";
import { RecordingActivityLog } from "@shared-kernel/testing/recording-activity-log";
import type { PinoLogger } from "nestjs-pino";

/**
 * The demo quota ledger against a real MySQL/MariaDB (PFA-338): the `Users` row lock that keeps
 * parallel claims from exceeding a quota, the unique key of an edit, and a category claim joining a
 * use case's own transaction (which already holds that lock) instead of waiting on it.
 *
 * Runs only when `TEST_DATABASE_URL` names a database with PFA's schema applied, like
 * transactions.e2e-spec.ts (CI's `ci-db` job); skipped otherwise. No Nest app, no Redis.
 */
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const describeWithDatabase = TEST_DATABASE_URL ? describe : describe.skip;

const spendingCreation = { action: QUOTA_ACTION.create, item: QUOTA_ITEM.spending, itemId: null };

describeWithDatabase("demo quota ledger against a real database (PFA-338)", () => {
  let prisma: PrismaService;
  let uow: PrismaUnitOfWork;
  let quotas: DemoQuotasService;
  const logger = { warn: jest.fn(), error: jest.fn() };
  const demoId = randomUUID();
  const normalId = randomUUID();

  const user = (ID: string, isDemo: boolean) => ({
    ID,
    name: "quota-test",
    password: "-",
    email: `quota-${ID}@test.invalid`,
    baseCurrency: "EUR",
    isDemo,
  });

  beforeAll(async () => {
    process.env.DATABASE_URL = TEST_DATABASE_URL;
    prisma = new PrismaService();
    await prisma.$connect();
    uow = new PrismaUnitOfWork(prisma, logger as never as PinoLogger);
    quotas = new DemoQuotasService(new PrismaDemoQuotaLedger(uow), new RecordingActivityLog());
    await prisma.users.createMany({ data: [user(demoId, true), user(normalId, false)] });
  });

  afterAll(async () => {
    const owned = { userID: { in: [demoId, normalId] } };
    await prisma.demoQuotaUsage.deleteMany({ where: owned });
    await prisma.categories.deleteMany({ where: owned });
    await prisma.users.deleteMany({ where: { ID: { in: [demoId, normalId] } } });
    await prisma.$disconnect();
  });

  it("never lets parallel claims at the limit exceed the quota", async () => {
    const answers = await Promise.allSettled(Array.from({ length: 8 }, () => quotas.claim(demoId, [spendingCreation])));

    expect(answers.filter((answer) => answer.status === "fulfilled")).toHaveLength(4);
    const refusals = answers.filter((answer) => answer.status === "rejected");
    expect(refusals).toHaveLength(4);
    expect(refusals.every((answer) => answer.reason instanceof DemoQuotaReached)).toBe(true);
    await expect(prisma.demoQuotaUsage.count({ where: { userID: demoId, item: QUOTA_ITEM.spending } })).resolves.toBe(
      4,
    );
  });

  it("lets two parallel edits of one item through once", async () => {
    const edit = { action: QUOTA_ACTION.edit, item: QUOTA_ITEM.recurring, itemId: randomUUID() };
    const answers = await Promise.allSettled([quotas.claim(demoId, [edit]), quotas.claim(demoId, [edit])]);
    expect(answers.filter((answer) => answer.status === "fulfilled")).toHaveLength(1);
  });

  it("records nothing for a normal account", async () => {
    for (let i = 0; i < 6; i++) await expect(quotas.claim(normalId, [spendingCreation])).resolves.toBeNull();
    await expect(prisma.demoQuotaUsage.count({ where: { userID: normalId } })).resolves.toBe(0);
  });

  it("claims a category inside the use case's own transaction, and refuses the 5th with nothing written", async () => {
    const categories = new CategoriesService(
      new PrismaCategoryRepository(uow),
      uow,
      new DemoCategoryCreationQuota(quotas),
      new RecordingActivityLog(),
    );
    // As RecordSpending does: the outer unit of work already holds the owner's `Users` lock.
    const inUseCase = (name: string) =>
      uow.run(async () => {
        await uow.lock(Prisma.sql`SELECT ID FROM Users WHERE ID = ${demoId} FOR UPDATE`);
        return categories.findOrCreate({ name, color: "#000" }, demoId);
      });

    for (let i = 0; i < 4; i++) await inUseCase(`quota-cat-${i}`);
    await expect(inUseCase("quota-cat-4")).rejects.toBeInstanceOf(DemoQuotaReached);
    await expect(prisma.categories.count({ where: { userID: demoId } })).resolves.toBe(4);
    await expect(inUseCase("quota-cat-0")).resolves.toBeDefined();
  });

  it("takes a claim back with the use case that rolls back", async () => {
    const before = await prisma.demoQuotaUsage.count({ where: { userID: demoId } });
    await expect(
      uow.run(async () => {
        await quotas.claim(demoId, [{ action: QUOTA_ACTION.image, item: QUOTA_ITEM.receipt, itemId: null }]);
        throw new Error("the use case failed");
      }),
    ).rejects.toThrow("the use case failed");
    await expect(prisma.demoQuotaUsage.count({ where: { userID: demoId } })).resolves.toBe(before);
  });
});
