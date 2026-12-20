import {
  NotADemoAccount,
  PrismaDemoAccountRepository,
} from "@contexts/identity/infrastructure/prisma-demo-account.repository";
import { dateOf } from "@contexts/identity/infrastructure/sample-data/demo-sample-data";
import type { PrismaService } from "@db/prisma.service";
import type { PrismaUnitOfWork } from "@db/prisma-unit-of-work";

const WRITTEN_TABLES = ["categories", "dashboards", "recurrings", "exceptionals", "spendings"];

/** A transaction client faked down to what a top-up reads and writes; every write is a spy. */
function fakePrisma(user: { ID: string } | null, seededThrough: Date) {
  const tx: Record<string, Record<string, jest.Mock>> = {
    demoAccounts: {
      findUnique: jest.fn().mockResolvedValue({ ID: "demo-1", userID: "user-1", seededThrough }),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    users: { findFirst: jest.fn().mockResolvedValue(user) },
  };
  for (const table of WRITTEN_TABLES) {
    tx[table] = { findMany: jest.fn().mockResolvedValue([]), createMany: jest.fn().mockResolvedValue({ count: 0 }) };
  }
  const prisma = { $transaction: jest.fn((run: (client: typeof tx) => Promise<unknown>) => run(tx)) };
  return { tx, repository: new PrismaDemoAccountRepository(prisma as never as PrismaService, {} as PrismaUnitOfWork) };
}

const writes = (tx: Record<string, Record<string, jest.Mock>>) =>
  [tx.demoAccounts.updateMany, ...WRITTEN_TABLES.map((table) => tx[table].createMany)].flatMap((spy) => spy.mock.calls);

/** PFA-337 — the top-up's own guard: sample rows are only ever written to an account flagged demo. */
describe("PrismaDemoAccountRepository.topUpSampleData", () => {
  const TODAY = new Date(2026, 11, 20, 9, 0);
  const SIX_DAYS_AGO = dateOf({ y: 2026, m: 11, d: 14 });

  it("refuses an account that is not flagged demo, and writes nothing", async () => {
    const { tx, repository } = fakePrisma(null, SIX_DAYS_AGO);
    await expect(repository.topUpSampleData("demo-1", TODAY)).rejects.toBeInstanceOf(NotADemoAccount);
    expect(tx.users.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { ID: "user-1", isDemo: true } }));
    expect(writes(tx)).toEqual([]);
  });

  it("claims the missing days, then writes them for a demo account", async () => {
    const { tx, repository } = fakePrisma({ ID: "user-1" }, SIX_DAYS_AGO);
    const added = await repository.topUpSampleData("demo-1", TODAY);
    expect(added).toBeGreaterThan(0);
    expect(tx.demoAccounts.updateMany).toHaveBeenCalledWith({
      where: { ID: "demo-1", seededThrough: SIX_DAYS_AGO },
      data: { seededThrough: dateOf({ y: 2026, m: 11, d: 20 }) },
    });
    const spendings = tx.spendings.createMany.mock.calls.flatMap(([{ data }]) => data);
    expect(spendings.every((row: { userID: string }) => row.userID === "user-1")).toBe(true);
  });

  it("writes nothing when the account is already up to date", async () => {
    const { tx, repository } = fakePrisma({ ID: "user-1" }, dateOf({ y: 2026, m: 11, d: 20 }));
    expect(await repository.topUpSampleData("demo-1", TODAY)).toBe(0);
    expect(writes(tx)).toEqual([]);
  });

  it("writes nothing when a concurrent sign-in claimed the days first", async () => {
    const { tx, repository } = fakePrisma({ ID: "user-1" }, SIX_DAYS_AGO);
    tx.demoAccounts.updateMany.mockResolvedValue({ count: 0 });
    expect(await repository.topUpSampleData("demo-1", TODAY)).toBe(0);
    expect(WRITTEN_TABLES.flatMap((table) => tx[table].createMany.mock.calls)).toEqual([]);
  });
});
