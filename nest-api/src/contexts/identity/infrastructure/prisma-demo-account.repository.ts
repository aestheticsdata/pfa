import type { Account } from "@contexts/identity/domain/account";
import { DemoAccount } from "@contexts/identity/domain/demo-account";
import type { DemoAccountState, DemoProvisioning } from "@contexts/identity/domain/interfaces/demoAccountTypes";
import { DemoAccountRepository } from "@contexts/identity/domain/ports/demo-account.repository";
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
import { PrismaService } from "@db/prisma.service";
import type { DemoAccounts, Prisma } from "@generated/prisma/client";
import { Injectable } from "@nestjs/common";

/** Creating an account with ~1,000 sample rows takes a moment; Prisma's 5 s default is tight on a busy box. */
const PROVISION_TIMEOUT_MS = 30_000;
const SPENDINGS_PER_INSERT = 500;

const toDemo = (row: DemoAccounts) =>
  DemoAccount.restore({
    id: row.ID,
    number: row.number,
    userId: row.userID,
    tokenHash: row.tokenHash,
    tokenCipher: row.tokenCipher,
    label: row.label,
    recipientName: row.recipientName,
    linkedinUrl: row.linkedinUrl,
    contactEmail: row.contactEmail,
    notes: row.notes,
    lifetimeHours: row.lifetimeHours,
    createdAt: row.createdAt,
    firstUsedAt: row.firstUsedAt,
    deletedAt: row.deletedAt,
  });

const toRow = (state: DemoAccountState) => ({
  ID: state.id,
  number: state.number,
  userID: state.userId,
  tokenHash: state.tokenHash,
  tokenCipher: state.tokenCipher,
  label: state.label,
  recipientName: state.recipientName,
  linkedinUrl: state.linkedinUrl,
  contactEmail: state.contactEmail,
  notes: state.notes,
  lifetimeHours: state.lifetimeHours,
  createdAt: state.createdAt,
  firstUsedAt: state.firstUsedAt,
  deletedAt: state.deletedAt,
});

type SampleRows = ReturnType<typeof demoSampleData>;

/** A demo account's top-up is a few days of rows; the lock on its row keeps it to one sign-in at a time. */
const TOP_UP_TIMEOUT_MS = 15_000;

/** Raised when a top-up reaches an account that is not flagged demo: it must never be written to. */
export class NotADemoAccount extends Error {
  constructor(userId: string) {
    super(`Refusing to seed ${userId}: not a demo account`);
  }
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
  constructor(private readonly prisma: PrismaService) {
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
    await this.prisma.demoAccounts.update({
      where: { ID: demo.id },
      data: { label, recipientName, linkedinUrl, contactEmail, notes, lifetimeHours },
    });
  }

  async markFirstUse(id: string, at: Date): Promise<void> {
    await this.prisma.demoAccounts.updateMany({ where: { ID: id, firstUsedAt: null }, data: { firstUsedAt: at } });
  }
}
