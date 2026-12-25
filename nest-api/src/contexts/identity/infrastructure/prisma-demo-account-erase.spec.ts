import { MAILBOX_KEPT } from "@contexts/identity/domain/demo-mailbox";
import {
  NotADemoAccount,
  PrismaDemoAccountRepository,
} from "@contexts/identity/infrastructure/prisma-demo-account.repository";
import type { PrismaService } from "@db/prisma.service";
import type { PrismaUnitOfWork } from "@db/prisma-unit-of-work";

const OWNED_TABLES = [
  "receiptProposals",
  "spendings",
  "spendingGroups",
  "recurrings",
  "dashboards",
  "exceptionals",
  "stores",
  "productTypes",
  "categories",
  "demoQuotaUsage",
  "demoActivities",
  "demoNotifications",
];

/** The activity log and notices (PFA-339) are kept by the demo row's id, every other table by the user's. */
const DEMO_ROW_TABLES = ["demoActivities", "demoNotifications"];
const ownedBy = (table: string) =>
  DEMO_ROW_TABLES.includes(table) ? { demoAccountID: "demo-1" } : { userID: "user-1" };

const AT = new Date("2026-12-20T10:00:00Z");

/** A transaction client faked down to what a deletion reads and writes; every write is a spy. */
function fakePrisma(row: { userID: string | null } | null, users: { exists: boolean; demo: boolean }) {
  const tx: Record<string, Record<string, jest.Mock>> = {
    demoAccounts: {
      findUnique: jest.fn().mockResolvedValue(row && { ID: "demo-1", deletedAt: null, ...row }),
      update: jest.fn().mockResolvedValue({}),
    },
    users: {
      findUnique: jest.fn().mockResolvedValue(users.exists ? { ID: "user-1" } : null),
      findFirst: jest.fn().mockResolvedValue(users.demo ? { ID: "user-1" } : null),
      deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
  };
  for (const table of OWNED_TABLES) tx[table] = { deleteMany: jest.fn().mockResolvedValue({ count: 3 }) };
  const uow = { db: tx, lock: jest.fn().mockResolvedValue(undefined), run: (work: () => Promise<unknown>) => work() };
  const repository = new PrismaDemoAccountRepository({} as PrismaService, uow as never as PrismaUnitOfWork);
  return { tx, uow, repository };
}

const deletions = (tx: Record<string, Record<string, jest.Mock>>) =>
  [...OWNED_TABLES, "users"].flatMap((table) => tx[table].deleteMany.mock.calls);

/** PFA-340 — the deletion's own guard: only a user flagged demo, never the admin, scoped by its id. */
describe("PrismaDemoAccountRepository.erase", () => {
  it("refuses a user not flagged demo, or the admin, and deletes nothing", async () => {
    const { tx, uow, repository } = fakePrisma({ userID: "user-1" }, { exists: true, demo: false });
    await expect(repository.erase("demo-1", AT)).rejects.toBeInstanceOf(NotADemoAccount);
    expect(uow.lock).toHaveBeenCalledTimes(1);
    expect(tx.users.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { ID: "user-1", isDemo: true, role: "user" } }),
    );
    expect(deletions(tx)).toEqual([]);
    expect(tx.demoAccounts.update).not.toHaveBeenCalled();
  });

  it("deletes every row of that user only, the user under the demo filter, and closes the row", async () => {
    const { tx, repository } = fakePrisma({ userID: "user-1" }, { exists: true, demo: true });
    expect(await repository.erase("demo-1", AT)).toBe("user-1");
    for (const table of OWNED_TABLES) {
      expect(tx[table].deleteMany).toHaveBeenCalledWith({ where: ownedBy(table) });
    }
    expect(tx.users.deleteMany).toHaveBeenCalledWith({ where: { ID: "user-1", isDemo: true, role: "user" } });
    const { data } = tx.demoAccounts.update.mock.calls[0][0];
    expect(data).toMatchObject({ userID: null, deletedAt: AT, tokenCipher: "" });
    // Its mailbox's secrets go too; the id stays until the mailbox is deleted (PFA-351).
    expect(data).toMatchObject({ mailboxAddress: null, mailboxLinkCipher: null, mailboxPasswordCipher: null });
    expect(data).not.toHaveProperty("mailboxID");
    expect(data.tokenHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("rolls back when the user delete does not match exactly one demo account", async () => {
    const { tx, repository } = fakePrisma({ userID: "user-1" }, { exists: true, demo: true });
    tx.users.deleteMany.mockResolvedValue({ count: 0 });
    await expect(repository.erase("demo-1", AT)).rejects.toBeInstanceOf(NotADemoAccount);
    expect(tx.demoAccounts.update).not.toHaveBeenCalled();
  });

  it("only closes the row of an account already gone, or one already deleted", async () => {
    for (const row of [{ userID: "user-1" }, { userID: null }]) {
      const { tx, repository } = fakePrisma(row, { exists: false, demo: false });
      await repository.erase("demo-1", AT);
      expect(deletions(tx)).toEqual([]);
      expect(tx.demoAccounts.update).toHaveBeenCalled();
    }
  });

  it("does nothing for an unknown id", async () => {
    const { tx, repository } = fakePrisma(null, { exists: true, demo: true });
    expect(await repository.erase("nope", AT)).toBeNull();
    expect(deletions(tx)).toEqual([]);
  });

  it("leaves none of the deleted account's rows, its activity log and notices included (PFA-339)", async () => {
    const { tx, repository } = fakePrisma({ userID: "user-1" }, { exists: true, demo: true });
    await repository.erase("demo-1", AT);
    const untouched = OWNED_TABLES.filter((table) => tx[table].deleteMany.mock.calls.length !== 1);
    expect(untouched).toEqual([]);
    expect(tx.demoActivities.deleteMany).toHaveBeenCalledWith({ where: { demoAccountID: "demo-1" } });
    expect(tx.demoNotifications.deleteMany).toHaveBeenCalledWith({ where: { demoAccountID: "demo-1" } });
  });
});

/** PFA-351 — the mailbox on the row, against a deletion at the same moment. */
describe("PrismaDemoAccountRepository.keepMailbox", () => {
  const mailbox = {
    id: "mailbox-1",
    address: "a@mail.test",
    login: "a@mail.test",
    linkCipher: "link",
    passwordCipher: "password",
    endsAt: AT,
  };
  const keepOn = async (row: { deletedAt: Date | null; mailboxID: string | null }) => {
    const { tx, uow, repository } = fakePrisma(null, { exists: true, demo: true });
    tx.demoAccounts.findUniqueOrThrow = jest.fn().mockResolvedValue({ ID: "demo-1", ...row });
    const kept = await repository.keepMailbox("demo-1", mailbox);
    expect(uow.lock).toHaveBeenCalledTimes(1);
    return { kept, data: tx.demoAccounts.update.mock.calls[0][0].data };
  };

  it("keeps it whole, and tells the first time from the next ones", async () => {
    const first = await keepOn({ deletedAt: null, mailboxID: null });
    expect(first.kept).toBe(MAILBOX_KEPT.first);
    expect(first.data).toEqual({
      mailboxID: "mailbox-1",
      mailboxAddress: "a@mail.test",
      mailboxLogin: "a@mail.test",
      mailboxLinkCipher: "link",
      mailboxPasswordCipher: "password",
      mailboxEndsAt: AT,
    });
    expect((await keepOn({ deletedAt: null, mailboxID: "mailbox-1" })).kept).toBe(MAILBOX_KEPT.again);
  });

  it("keeps the id only on a deleted account", async () => {
    const { kept, data } = await keepOn({ deletedAt: AT, mailboxID: null });
    expect(kept).toBe(MAILBOX_KEPT.accountDeleted);
    expect(data).toEqual({ mailboxID: "mailbox-1" });
  });
});
