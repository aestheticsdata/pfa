import { randomBytes } from "node:crypto";
import type { Account } from "@contexts/identity/domain/account";
import { DemoAccount } from "@contexts/identity/domain/demo-account";
import { MAILBOX_KEPT } from "@contexts/identity/domain/demo-mailbox";
import type {
  DemoAccountState,
  DemoPasswordSecret,
  DemoProvisioning,
} from "@contexts/identity/domain/interfaces/demoAccountTypes";
import type { KeptMailbox, MailboxKept } from "@contexts/identity/domain/interfaces/demoMailboxTypes";
import type { WaitingNews } from "@contexts/identity/domain/interfaces/keepsakeTypes";
import { nextMoment } from "@contexts/identity/domain/keepsake";
import { DemoAccountRepository } from "@contexts/identity/domain/ports/demo-account.repository";
import { ROLE } from "@contexts/identity/domain/role";
import {
  dateOf,
  demoSampleData,
  demoSeedRange,
  nothingYet,
  ymdOf,
  ymdOfStored,
} from "@contexts/identity/infrastructure/sample-data/demo-sample-data";
import type { DemoSeedState } from "@contexts/identity/infrastructure/sample-data/interfaces/sampleDataTypes";
import { CATS, monthKey, topUpRange } from "@contexts/identity/infrastructure/sample-data/sample-life";
import type { Db } from "@db/interfaces/transactionTypes";
import { PrismaService } from "@db/prisma.service";
import { PrismaUnitOfWork } from "@db/prisma-unit-of-work";
import { type DemoAccounts, Prisma } from "@generated/prisma/client";
import { Injectable } from "@nestjs/common";

/** Creating an account with ~1,000 sample rows takes a moment; Prisma's 5 s default is tight on a busy box. */
const PROVISION_TIMEOUT_MS = 30_000;
const SPENDINGS_PER_INSERT = 500;

const toMailbox = (row: DemoAccounts): KeptMailbox | null =>
  row.mailboxID
    ? {
        id: row.mailboxID,
        address: row.mailboxAddress,
        login: row.mailboxLogin,
        linkCipher: row.mailboxLinkCipher,
        passwordCipher: row.mailboxPasswordCipher,
        endsAt: row.mailboxEndsAt,
      }
    : null;

/** Everything of a mailbox but its id. */
const NO_MAILBOX_DETAILS = {
  mailboxAddress: null,
  mailboxLogin: null,
  mailboxLinkCipher: null,
  mailboxPasswordCipher: null,
  mailboxEndsAt: null,
};

const toDemo = (row: DemoAccounts) =>
  DemoAccount.restore({
    id: row.ID,
    number: row.number,
    userId: row.userID,
    tokenHash: row.tokenHash,
    tokenCipher: row.tokenCipher,
    passwordCipher: row.passwordCipher,
    label: row.label,
    recipientName: row.recipientName,
    linkedinUrl: row.linkedinUrl,
    contactEmail: row.contactEmail,
    notes: row.notes,
    lifetimeHours: row.lifetimeHours,
    createdAt: row.createdAt,
    firstUsedAt: row.firstUsedAt,
    deletedAt: row.deletedAt,
    mailbox: toMailbox(row),
  });

/** A new row: an account has no mailbox yet when it is created (PFA-351). */
const toRow = (state: DemoAccountState) => ({
  ID: state.id,
  number: state.number,
  userID: state.userId,
  tokenHash: state.tokenHash,
  tokenCipher: state.tokenCipher,
  passwordCipher: state.passwordCipher,
  label: state.label,
  recipientName: state.recipientName,
  linkedinUrl: state.linkedinUrl,
  contactEmail: state.contactEmail,
  notes: state.notes,
  lifetimeHours: state.lifetimeHours,
  createdAt: state.createdAt,
  firstUsedAt: state.firstUsedAt,
  deletedAt: state.deletedAt,
  keepsakeChangedAt: state.createdAt,
});

type SampleRows = ReturnType<typeof demoSampleData>;

/** A demo account's top-up is a few days of rows; the lock on its row keeps it to one sign-in at a time. */
const TOP_UP_TIMEOUT_MS = 15_000;

/** Raised when a top-up or a deletion reaches an account that is not flagged demo: it is never touched. */
export class NotADemoAccount extends Error {
  constructor(userId: string) {
    super(`Refusing to touch ${userId}: not a demo account`);
  }
}

/**
 * The only users this repository may ever write to or delete: flagged demo, and never the admin
 * (PFA-340), whatever row points at them. Every deletion re-reads this filter in its transaction.
 */
const demoUserWhere = (userId: string) => ({ ID: userId, isDemo: true, role: ROLE.user });

/**
 * Everything a user owns, children before parents: receipt lines and proposals go with their
 * spending, spendings before the groups, stores, product types and categories they point at.
 */
async function deleteOwnedRows(tx: Db, userId: string, demoAccountId: string): Promise<void> {
  const where = { userID: userId };
  await tx.receiptProposals.deleteMany({ where });
  await tx.spendings.deleteMany({ where });
  await tx.spendingGroups.deleteMany({ where });
  await tx.recurrings.deleteMany({ where });
  await tx.dashboards.deleteMany({ where });
  await tx.exceptionals.deleteMany({ where });
  await tx.stores.deleteMany({ where });
  await tx.productTypes.deleteMany({ where });
  await tx.categories.deleteMany({ where });
  // The account's quota ledger (PFA-338): nothing left to count once the account is gone.
  await tx.demoQuotaUsage.deleteMany({ where });
  // Its activity log and the admin's notices about it (PFA-339), kept by the demo row's id.
  const demo = { demoAccountID: demoAccountId };
  await tx.demoActivities.deleteMany({ where: demo });
  await tx.demoNotifications.deleteMany({ where: demo });
}

const monthOf = (date: Date) => monthKey(date.getUTCFullYear(), date.getUTCMonth());

/** What a demo account already holds, read back so a top-up never makes a month's budget or charges twice. */
async function loadSeedState(tx: Prisma.TransactionClient, userId: string): Promise<DemoSeedState> {
  const where = { userID: userId };
  const categories = await tx.categories.findMany({ where, select: { ID: true, name: true } });
  const dashboards = await tx.dashboards.findMany({ where, select: { dateFrom: true, initialAmount: true } });
  const recurrings = await tx.recurrings.findMany({ where, select: { dateFrom: true } });
  const exceptionals = await tx.exceptionals.findMany({ where, select: { label: true } });
  const idByName = new Map(categories.map((c) => [c.name, c.ID]));
  const categoryIds = new Map<string, string>();
  for (const category of CATS) {
    const id = idByName.get(category.name);
    if (id) categoryIds.set(category.id, id);
  }
  return {
    userId,
    categoryIds,
    existing: {
      categoryIDs: new Set(categories.map((c) => c.ID)),
      dashboardMonths: new Set(dashboards.map((d) => monthOf(d.dateFrom))),
      budgetByMonth: new Map(dashboards.map((d) => [monthOf(d.dateFrom), Number(d.initialAmount)])),
      recurringMonths: new Set(recurrings.map((r) => monthOf(r.dateFrom))),
      exceptionalLabels: new Set(exceptionals.map((e) => e.label)),
    },
  };
}

const chunk = <T>(rows: T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(rows.length / size) }, (_, i) => rows.slice(i * size, i * size + size));

/**
 * Sample rows go straight to the tables, never through the spending use cases: they are no user
 * action: quotas (PFA-338) and the activity log (PFA-339) are kept by those use cases, so sample
 * rows never reach them. `DemoAccounts.seededThrough` is the last day sample data was written for.
 */
async function insertSampleRows(tx: Prisma.TransactionClient, data: SampleRows): Promise<void> {
  if (data.categoryRows.length) await tx.categories.createMany({ data: data.categoryRows as never });
  if (data.dashboardRows.length) await tx.dashboards.createMany({ data: data.dashboardRows as never });
  if (data.recurringRows.length) await tx.recurrings.createMany({ data: data.recurringRows as never });
  if (data.exceptionalRows.length) await tx.exceptionals.createMany({ data: data.exceptionalRows as never });
  for (const rows of chunk(data.spendingRows, SPENDINGS_PER_INSERT)) {
    await tx.spendings.createMany({ data: rows as never });
  }
}

@Injectable()
export class PrismaDemoAccountRepository extends DemoAccountRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly uow: PrismaUnitOfWork,
  ) {
    super();
  }

  async all(): Promise<DemoAccount[]> {
    return (await this.prisma.demoAccounts.findMany()).map(toDemo);
  }

  async byId(id: string): Promise<DemoAccount | null> {
    const row = await this.prisma.demoAccounts.findUnique({ where: { ID: id } });
    return row && toDemo(row);
  }

  async byTokenHash(tokenHash: string): Promise<DemoAccount | null> {
    const row = await this.prisma.demoAccounts.findUnique({ where: { tokenHash } });
    return row && toDemo(row);
  }

  async byUserId(userId: string): Promise<DemoAccount | null> {
    const row = await this.prisma.demoAccounts.findUnique({ where: { userID: userId } });
    return row && toDemo(row);
  }

  async provision(account: Account, { demo, today }: DemoProvisioning): Promise<void> {
    const user = account.snapshot();
    const range = demoSeedRange(today);
    const data = demoSampleData({ userId: user.id, existing: nothingYet(), categoryIds: new Map() }, range);
    await this.prisma.$transaction(
      async (tx) => {
        await tx.users.create({
          data: {
            ID: user.id,
            name: user.name,
            email: user.email,
            password: user.passwordHash,
            baseCurrency: user.baseCurrency,
            language: user.language,
            registerDate: user.registerDate,
            isDemo: true,
          },
        });
        await tx.demoAccounts.create({ data: { ...toRow(demo), seededThrough: dateOf(range.to) } });
        await insertSampleRows(tx, data);
      },
      { timeout: PROVISION_TIMEOUT_MS },
    );
  }

  async topUpSampleData(id: string, today: Date): Promise<number> {
    return this.prisma.$transaction(
      async (tx) => {
        const row = await tx.demoAccounts.findUnique({ where: { ID: id } });
        if (!row?.userID) return 0;
        // The hard check: sample rows are only ever written to an account flagged demo.
        const user = await tx.users.findFirst({ where: { ID: row.userID, isDemo: true }, select: { ID: true } });
        if (!user) throw new NotADemoAccount(row.userID);
        const range = topUpRange(ymdOfStored(row.seededThrough), ymdOf(today));
        if (!range) return 0;
        // Claimed before writing: a second sign-in at the same moment finds the day moved and adds nothing.
        const claimed = await tx.demoAccounts.updateMany({
          where: { ID: id, seededThrough: row.seededThrough },
          data: { seededThrough: dateOf(range.to) },
        });
        if (claimed.count === 0) return 0;
        const data = demoSampleData(await loadSeedState(tx, user.ID), range);
        await insertSampleRows(tx, data);
        return data.spendingRows.length;
      },
      { timeout: TOP_UP_TIMEOUT_MS },
    );
  }

  async save(demo: DemoAccount): Promise<void> {
    const { label, recipientName, linkedinUrl, contactEmail, notes, lifetimeHours } = demo.snapshot();
    await this.uow.run(async () => {
      await this.uow.lock(Prisma.sql`SELECT ID FROM DemoAccounts WHERE ID = ${demo.id} FOR UPDATE`);
      await this.uow.db.demoAccounts.update({
        where: { ID: demo.id },
        data: { label, recipientName, linkedinUrl, contactEmail, notes, lifetimeHours },
      });
      await this.markChanged(demo.id);
    });
  }

  /**
   * One unit of work (PFA-341): one transaction, retried once on a lock conflict, rolled back whole
   * on any failure. The row is locked first, so a manual delete and the job run one after the other.
   */
  async erase(id: string, at: Date): Promise<string | null> {
    return this.uow.run(async () => {
      const tx = this.uow.db;
      await this.uow.lock(Prisma.sql`SELECT ID FROM DemoAccounts WHERE ID = ${id} FOR UPDATE`);
      const row = await tx.demoAccounts.findUnique({ where: { ID: id } });
      if (!row) return null;
      const userId = row.userID;
      // A user already gone leaves only the row to close; any other has to pass the check.
      const user = userId && (await tx.users.findUnique({ where: { ID: userId }, select: { ID: true } }));
      if (user && userId) {
        // The hard check, before any write: only a user flagged demo, and never the admin.
        const demoUser = await tx.users.findFirst({ where: demoUserWhere(userId), select: { ID: true } });
        if (!demoUser) throw new NotADemoAccount(userId);
        await deleteOwnedRows(tx, userId, id);
        const deleted = await tx.users.deleteMany({ where: demoUserWhere(userId) });
        if (deleted.count !== 1) throw new NotADemoAccount(userId);
      }
      await tx.demoAccounts.update({
        where: { ID: id },
        // The link is forgotten too: no cipher to reveal, and a hash no token was ever made for.
        // Of its mailbox only the id stays, until the mailbox itself is deleted (PFA-351).
        data: {
          userID: null,
          deletedAt: row.deletedAt ?? at,
          tokenCipher: "",
          passwordCipher: null,
          tokenHash: randomBytes(32).toString("hex"),
          ...NO_MAILBOX_DETAILS,
        },
      });
      if (!row.deletedAt) await this.markChanged(id);
      return userId;
    });
  }

  async setPassword(id: string, { passwordHash, passwordCipher }: DemoPasswordSecret): Promise<void> {
    await this.uow.run(async () => {
      const tx = this.uow.db;
      await this.uow.lock(Prisma.sql`SELECT ID FROM DemoAccounts WHERE ID = ${id} FOR UPDATE`);
      const row = await tx.demoAccounts.findUnique({ where: { ID: id } });
      if (!row?.userID) throw new NotADemoAccount(id);
      // The hard check, as for a deletion: only a user flagged demo, and never the admin.
      const updated = await tx.users.updateMany({ where: demoUserWhere(row.userID), data: { password: passwordHash } });
      if (updated.count !== 1) throw new NotADemoAccount(row.userID);
      await tx.demoAccounts.update({ where: { ID: id }, data: { passwordCipher } });
      await this.markChanged(id);
    });
  }

  /** Under the row's lock, so a deletion at the same moment is either seen here or sees the mailbox. */
  async keepMailbox(id: string, mailbox: KeptMailbox): Promise<MailboxKept> {
    return this.uow.run(async () => {
      const tx = this.uow.db;
      await this.uow.lock(Prisma.sql`SELECT ID FROM DemoAccounts WHERE ID = ${id} FOR UPDATE`);
      const row = await tx.demoAccounts.findUniqueOrThrow({ where: { ID: id } });
      if (row.deletedAt) {
        await tx.demoAccounts.update({ where: { ID: id }, data: { mailboxID: mailbox.id } });
        return MAILBOX_KEPT.accountDeleted;
      }
      await tx.demoAccounts.update({
        where: { ID: id },
        data: {
          mailboxID: mailbox.id,
          mailboxAddress: mailbox.address,
          mailboxLogin: mailbox.login,
          mailboxLinkCipher: mailbox.linkCipher,
          mailboxPasswordCipher: mailbox.passwordCipher,
          mailboxEndsAt: mailbox.endsAt,
        },
      });
      // Asked again, Postwell gives the same mailbox with the same secrets: only its end moved.
      if (row.mailboxID !== mailbox.id) await this.markChanged(id);
      return row.mailboxID ? MAILBOX_KEPT.again : MAILBOX_KEPT.first;
    });
  }

  async forgetMailbox(id: string, mailboxId: string): Promise<void> {
    await this.prisma.demoAccounts.updateMany({
      where: { ID: id, mailboxID: mailboxId },
      data: { mailboxID: null, ...NO_MAILBOX_DETAILS },
    });
  }

  async markFirstUse(id: string, at: Date): Promise<void> {
    await this.uow.run(async () => {
      const where = { ID: id, firstUsedAt: null };
      const first = await this.uow.db.demoAccounts.updateMany({ where, data: { firstUsedAt: at } });
      // The account has an end from now on.
      if (first.count > 0) await this.markChanged(id);
    });
  }

  async waitingNews(now: Date): Promise<WaitingNews[]> {
    // Written before it is sent, so that each new try has the same moment.
    await this.prisma.demoAccounts.updateMany({
      where: { keepsakePending: true, keepsakeChangedAt: null },
      data: { keepsakeChangedAt: now },
    });
    const rows = await this.prisma.demoAccounts.findMany({
      where: { keepsakePending: true },
      orderBy: { number: "asc" },
    });
    return rows.flatMap((row) =>
      row.keepsakeChangedAt ? [{ demo: toDemo(row), changedAt: row.keepsakeChangedAt }] : [],
    );
  }

  async newsSettled(id: string, changedAt: Date): Promise<void> {
    await this.prisma.demoAccounts.updateMany({
      where: { ID: id, keepsakeChangedAt: changedAt },
      data: { keepsakePending: false },
    });
  }

  /**
   * Keepsake has to hear of this change (PFA-358). Called last in the change's own unit of work, which holds
   * the row's lock: of two changes, the later moment is always the one that saw the other.
   */
  private async markChanged(id: string): Promise<void> {
    const where = { ID: id };
    const { demoAccounts } = this.uow.db;
    const row = await demoAccounts.findUnique({ where, select: { keepsakeChangedAt: true } });
    const keepsakeChangedAt = nextMoment(row?.keepsakeChangedAt ?? null, new Date());
    await demoAccounts.update({ where, data: { keepsakePending: true, keepsakeChangedAt } });
  }
}
