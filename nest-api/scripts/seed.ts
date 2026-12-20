/**
 * Mock-data seeder for the local demo account `local.dev@mock.io`.
 *
 * Generates a coherent city life on ~3500 €/month: monthly budgets, ~12
 * recurring charges, ~14 categories and thousands of realistic variable
 * spendings, plus a few one-off exceptionals. All of it in English — shops,
 * categories, charges — because the demo film and the stills made from this
 * account go on an English portfolio page.
 *
 * Two modes, selected on the CLI (the date range is ALWAYS required — or
 * worked out, by --top-up):
 *
 *   pnpm seed -- --from <YYYY-MM-DD> [--to <YYYY-MM-DD>] [--wipe]
 *   pnpm seed -- --top-up [--to <YYYY-MM-DD>]
 *   pnpm seed -- --add-groups [--from <YYYY-MM-DD>] [--to <YYYY-MM-DD>]
 *
 *   • default (append)  — nothing is deleted. Budgets/recurrings are created
 *     only for months that don't already have them (so monthly totals stay
 *     correct), but SPENDINGS are always generated for every day in the range
 *     and added, even on days that already have spendings. Re-running a range
 *     just piles on more spendings — by design, kept simple.
 *   • --wipe            — deletes ALL of this account's seeded rows first, then
 *     regenerates the whole range from scratch.
 *   • --top-up          — append mode from the day after the account's last
 *     spending, read from the database: the date the guide used to ask for by
 *     hand. A no-op when the account is already up to date, so it is safe to
 *     run before every demo take (front/e2e/demo/demo.setup.ts does).
 *
 *   • --add-groups      — no new spending: regroups some of the account's existing
 *     spendings into groups and gives some others a shared receipt (PFA-194).
 *     Every seeding run does the same on the spendings it generates.
 *
 *   --to defaults to today when omitted.
 *
 * The PRNG is seeded per-month, so each month is reproducible on its own.
 *
 * NOTE: this is a standalone tool, not app code — it imports the gitignored
 * generated Prisma client by relative path (no path alias exists for it).
 *
 * See scripts/seeding-guide.md for the full guide.
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// --- inline .env loader (dotenv is not installed; Node 18 has no --env-file) ---
function loadEnv(): void {
  const raw = readFileSync(resolve(__dirname, "..", ".env"), "utf8");
  for (const line of raw.split("\n")) {
    const m = line.match(/^\s*([\w.]+)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    const value = m[2].replace(/^["']|["']$/g, "");
    if (process.env[m[1]] === undefined) process.env[m[1]] = value;
  }
}
loadEnv();

import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../generated/prisma/client";
import type {
  Existing,
  SeedOwner,
  Ymd,
} from "../src/contexts/identity/infrastructure/sample-data/interfaces/sampleDataTypes";
// The generation itself is shared with the recruiter demo accounts (PFA-337).
import {
  CATS,
  EXCEPTIONALS,
  FORMER_EXCEPTIONAL_LABELS,
  generate,
  monthKey,
  ord,
  rand,
  reseed,
  topUpRange,
  utc,
} from "../src/contexts/identity/infrastructure/sample-data/sample-life";
import type { Decoration, SeedSpending } from "./seed-groups";
import { decorate } from "./seed-groups";
import { wipeSeedReceipts, writeReceipts } from "./seed-receipts";

function makePrisma(): PrismaClient {
  const parsed = new URL(process.env.DATABASE_URL as string);
  // Force IPv4: the mariadb driver resolves "localhost" to ::1, where MySQL isn't listening locally.
  const host = parsed.hostname === "localhost" ? "127.0.0.1" : parsed.hostname;
  const adapter = new PrismaMariaDb({
    host,
    port: parseInt(parsed.port || "3306", 10),
    user: decodeURIComponent(parsed.username),
    password: decodeURIComponent(parsed.password),
    database: parsed.pathname.replace("/", ""),
    connectionLimit: 10,
    allowPublicKeyRetrieval: true,
  });
  return new PrismaClient({ adapter });
}

// --------------------------------------------------------------------------
// Constants
// --------------------------------------------------------------------------
const USER_EMAIL = "local.dev@mock.io";
/**
 * Resolved from USER_EMAIL against the target database at startup, never hard-coded: the same
 * account carries a different id on every machine.
 */
let USER_ID = "";

// --------------------------------------------------------------------------
// CLI parsing
// --------------------------------------------------------------------------

class UsageError extends Error {}

const USAGE = `Usage: pnpm seed -- --from <YYYY-MM-DD> [--to <YYYY-MM-DD>] [--wipe]
       pnpm seed -- --top-up [--to <YYYY-MM-DD>]
       pnpm seed -- --add-groups [--from <YYYY-MM-DD>] [--to <YYYY-MM-DD>]

  --from <YYYY-MM-DD>   Start date (inclusive). Required, unless --top-up.
  --to   <YYYY-MM-DD>   End date (inclusive). Defaults to today.
  --wipe                Delete ALL of ${USER_EMAIL}'s seeded rows first, then
                        regenerate the whole range. Without it the script runs
                        in append mode: nothing is deleted, only data missing
                        from the range is added (safe & idempotent).
  --top-up              Append from the day after the account's last spending,
                        read from the database. Nothing to do when it is already
                        up to date. Not with --from or --wipe.
  --add-groups          Add no spending: regroup some existing spendings into
                        groups (one receipt, several categories) and give some
                        others a shared receipt. Whole history unless --from/--to.
                        Totals do not move. Not with --wipe or --top-up.

Examples:
  pnpm seed -- --wipe --from 2023-01-01            # full rebuild up to today
  pnpm seed -- --top-up                            # top up since the last run
  pnpm seed -- --from 2025-01-01 --to 2025-03-31   # backfill a window, non-destructive
  pnpm seed -- --add-groups                        # groups + shared receipts on what exists`;

const pad2 = (n: number): string => String(n).padStart(2, "0");
const fmt = (t: Ymd): string => `${t.y}-${pad2(t.m + 1)}-${pad2(t.d)}`;

function todayYmd(): Ymd {
  const now = new Date();
  return { y: now.getFullYear(), m: now.getMonth(), d: now.getDate() };
}

function parseDate(s: string): Ymd {
  const mm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!mm) throw new UsageError(`Invalid date "${s}" — expected YYYY-MM-DD.`);
  const y = +mm[1];
  const m = +mm[2] - 1;
  const d = +mm[3];
  const probe = new Date(Date.UTC(y, m, d));
  if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== m || probe.getUTCDate() !== d) {
    throw new UsageError(`Invalid calendar date "${s}".`);
  }
  return { y, m, d };
}

/** The day after, as a calendar day. */
/** What the command line asks for. `from` is null for --top-up: it is read from the database once connected. */
interface Options {
  from: Ymd | null;
  to: Ymd;
  wipe: boolean;
  topUp: boolean;
  /** Decorate the existing spendings only (PFA-194); `from` null = the whole history. */
  addGroups: boolean;
}

function parseArgs(argv: string[]): Options {
  let fromStr: string | undefined;
  let toStr: string | undefined;
  let wipe = false;
  let topUp = false;
  let addGroups = false;
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    const eq = a.indexOf("=");
    const flag = eq === -1 ? a : a.slice(0, eq);
    const inlineVal = eq === -1 ? undefined : a.slice(eq + 1);
    const nextVal = (): string | undefined => {
      if (inlineVal !== undefined) return inlineVal;
      i += 1;
      return argv[i];
    };
    switch (flag) {
      case "--":
        break; // pnpm forwards the `--` separator literally; ignore it
      case "--wipe":
        wipe = true;
        break;
      case "--top-up":
        topUp = true;
        break;
      case "--add-groups":
        addGroups = true;
        break;
      case "--from":
        fromStr = nextVal();
        break;
      case "--to":
        toStr = nextVal();
        break;
      case "--help":
      case "-h":
        throw new UsageError("");
      default:
        throw new UsageError(`Unknown argument: ${a}`);
    }
  }
  const to = toStr ? parseDate(toStr) : todayYmd();
  if (addGroups) {
    if (wipe || topUp) throw new UsageError("--add-groups only decorates what exists: not with --wipe or --top-up.");
    const from = fromStr ? parseDate(fromStr) : null;
    if (from && ord(from.y, from.m, from.d) > ord(to.y, to.m, to.d)) {
      throw new UsageError(`--from (${fromStr}) is after --to (${toStr ?? "today"}).`);
    }
    return { from, to, wipe, topUp, addGroups };
  }
  if (topUp) {
    if (fromStr) throw new UsageError("--top-up works out its own start: drop --from.");
    if (wipe) throw new UsageError("--top-up appends: it cannot --wipe.");
    return { from: null, to, wipe, topUp, addGroups };
  }
  if (!fromStr) throw new UsageError("Missing required --from.");
  const from = parseDate(fromStr);
  if (ord(from.y, from.m, from.d) > ord(to.y, to.m, to.d)) {
    throw new UsageError(`--from (${fromStr}) is after --to (${toStr ?? "today"}).`);
  }
  return { from, to, wipe, topUp, addGroups };
}

// --------------------------------------------------------------------------
// Existing state (what the account already holds) — drives append decisions.
// After a --wipe these are all empty, so the same code path regenerates fully.
// --------------------------------------------------------------------------
async function loadExisting(prisma: PrismaClient): Promise<Existing> {
  const cats = await prisma.categories.findMany({ where: { userID: USER_ID }, select: { ID: true } });
  const dashes = await prisma.dashboards.findMany({
    where: { userID: USER_ID },
    select: { dateFrom: true, initialAmount: true },
  });
  const recs = await prisma.recurrings.findMany({ where: { userID: USER_ID }, select: { dateFrom: true } });
  const excs = await prisma.exceptionals.findMany({ where: { userID: USER_ID }, select: { label: true } });

  const dashboardMonths = new Set<string>();
  const budgetByMonth = new Map<string, number>();
  for (const d of dashes) {
    const from = d.dateFrom as Date;
    const key = monthKey(from.getUTCFullYear(), from.getUTCMonth());
    dashboardMonths.add(key);
    budgetByMonth.set(key, Number(d.initialAmount));
  }
  const recurringMonths = new Set<string>();
  for (const r of recs) {
    const from = r.dateFrom as Date;
    recurringMonths.add(monthKey(from.getUTCFullYear(), from.getUTCMonth()));
  }
  return {
    categoryIDs: new Set(cats.map((c) => c.ID)),
    dashboardMonths,
    budgetByMonth,
    recurringMonths,
    exceptionalLabels: new Set(excs.map((e) => e.label)),
  };
}

// --------------------------------------------------------------------------
// Guards & wipe (scoped + guarded + FK-safe). Real exceptionals are kept.
// --------------------------------------------------------------------------
async function resolveUser(prisma: PrismaClient): Promise<void> {
  const user = await prisma.users.findUnique({ where: { email: USER_EMAIL } });
  if (!user) {
    throw new Error(
      `Refusing to run: no account ${USER_EMAIL} in this database. ` +
        "Create it through the app's signup, then re-run.",
    );
  }
  USER_ID = user.ID;
}

/**
 * The account's last spending day, as the database stores it — DATE_FORMAT, like the
 * verification below, so no timezone gets between the column and the calendar day.
 * Null for an account with no spending yet.
 */
async function lastSpendingDay(prisma: PrismaClient): Promise<Ymd | null> {
  const rows = (await prisma.$queryRawUnsafe(
    `SELECT DATE_FORMAT(MAX(date),'%Y-%m-%d') last FROM Spendings WHERE userID = '${USER_ID}'`,
  )) as Array<{ last: string | null }>;
  const last = rows[0]?.last;
  return last ? parseDate(last) : null;
}

/**
 * Where a --top-up starts: the day after the account's last spending. Null — and said so —
 * when that day is past `to`: the account is up to date, which is what makes the mode safe to
 * run before every demo take.
 */
async function topUpFrom(prisma: PrismaClient, to: Ymd): Promise<Ymd | null> {
  const last = await lastSpendingDay(prisma);
  if (!last) {
    throw new Error(
      `Nothing to top up: ${USER_EMAIL} has no spending yet. Seed it in full first ` +
        "(pnpm seed -- --wipe --from <YYYY-MM-DD>).",
    );
  }
  const range = topUpRange(last, to);
  if (!range) {
    console.log(`${USER_EMAIL} is up to date: its last spending is on ${fmt(last)}. Nothing to add.`);
    return null;
  }
  return range.from;
}

async function wipeAll(prisma: PrismaClient): Promise<void> {
  const s = await prisma.spendings.deleteMany({ where: { userID: USER_ID } });
  // Groups created by hand on the mock account (PFA-189) are empty by now.
  await prisma.spendingGroups.deleteMany({ where: { userID: USER_ID } });
  const r = await prisma.recurrings.deleteMany({ where: { userID: USER_ID } });
  const d = await prisma.dashboards.deleteMany({ where: { userID: USER_ID } });
  const c = await prisma.categories.deleteMany({ where: { userID: USER_ID } });
  // Only remove the exceptionals THIS script seeds (matched by label, today's or a former one),
  // so the pre-existing real exceptionals are preserved even on a full wipe.
  const e = await prisma.exceptionals.deleteMany({
    where: { userID: USER_ID, label: { in: [...EXCEPTIONALS.map((x) => x.label), ...FORMER_EXCEPTIONAL_LABELS] } },
  });
  // Receipt pictures this seeder drew (PFA-194) — matched by their prefix, nothing else.
  const files = await wipeSeedReceipts(USER_ID);
  console.log(
    `  wiped: spendings=${s.count} recurrings=${r.count} dashboards=${d.count} categories=${c.count} ` +
      `seededExceptionals=${e.count} (real exceptionals kept) seededReceipts=${files}`,
  );
}

const chunk = <T>(a: T[], n: number): T[][] =>
  Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

// --------------------------------------------------------------------------
// Groups & shared receipts (PFA-194)
// --------------------------------------------------------------------------
const categoryNameByID = new Map(CATS.map((c) => [c.id, c.name]));
/** Fixed seed: a decoration pass is reproducible for the same set of spendings. */
const DECORATE_SEED = 0x5eed9;

function decorateSpendings(spendings: SeedSpending[]): Decoration {
  reseed(DECORATE_SEED);
  return decorate(spendings, {
    random: rand,
    categoryName: (id) => (id ? categoryNameByID.get(id) : undefined),
  });
}

/**
 * --add-groups: decorates the spendings already in the account. Only plain rows (no group,
 * no receipt) on days that hold no group or receipt yet, so a second run never stacks a
 * second group on a day.
 */
async function addGroupsToExisting(prisma: PrismaClient, from: Ymd | null, to: Ymd): Promise<void> {
  const rows = await prisma.spendings.findMany({
    where: {
      userID: USER_ID,
      date: { ...(from ? { gte: utc(from.y, from.m, from.d) } : {}), lte: utc(to.y, to.m, to.d) },
    },
    select: { ID: true, date: true, label: true, amount: true, categoryID: true, groupID: true, invoicefile: true },
    orderBy: [{ date: "asc" }, { ID: "asc" }],
  });
  const taken = new Set(
    rows.filter((r) => r.groupID || r.invoicefile).map((r) => (r.date as Date).toISOString().slice(0, 10)),
  );
  const candidates: SeedSpending[] = rows
    .filter((r) => !taken.has((r.date as Date).toISOString().slice(0, 10)))
    .map((r) => ({
      ID: r.ID,
      date: r.date as Date,
      label: r.label,
      amount: Number(r.amount),
      categoryID: r.categoryID,
    }));

  const { groups, updates, receipts } = decorateSpendings(candidates);
  console.log(
    `Decorating: groups=${groups.length} regrouped/receipt rows=${updates.length} receipts=${receipts.length}`,
  );

  if (groups.length) {
    await prisma.spendingGroups.createMany({ data: groups.map((g) => ({ ...g, userID: USER_ID })) });
  }
  for (const c of chunk(updates, 200)) {
    await prisma.$transaction(c.map(({ ID, ...data }) => prisma.spendings.update({ where: { ID }, data })));
  }
  await writeReceipts(USER_ID, receipts);
}

// --------------------------------------------------------------------------
// Verification (range-agnostic all-time summary)
// --------------------------------------------------------------------------
async function verify(prisma: PrismaClient): Promise<void> {
  console.log("\n=== VERIFICATION ===");
  const perYear = (await prisma.$queryRawUnsafe(
    `SELECT YEAR(date) yr, COUNT(*) n, ROUND(SUM(amount)) total,
            DATE_FORMAT(MIN(date),'%Y-%m-%d') mn, DATE_FORMAT(MAX(date),'%Y-%m-%d') mx
     FROM Spendings WHERE userID = '${USER_ID}' GROUP BY yr ORDER BY yr`,
  )) as Array<Record<string, unknown>>;
  console.log("Spendings per year (all-time, raw DATE_FORMAT — proves no off-by-one):");
  for (const r of perYear) console.log(`  ${r.yr}: n=${r.n} total=${r.total}€ range=${r.mn}..${r.mx}`);

  const counts = {
    categories: await prisma.categories.count({ where: { userID: USER_ID } }),
    dashboards: await prisma.dashboards.count({ where: { userID: USER_ID } }),
    recurrings: await prisma.recurrings.count({ where: { userID: USER_ID } }),
    spendings: await prisma.spendings.count({ where: { userID: USER_ID } }),
    exceptionals: await prisma.exceptionals.count({ where: { userID: USER_ID } }),
    groups: await prisma.spendingGroups.count({ where: { userID: USER_ID } }),
    spendingsWithReceipt: await prisma.spendings.count({ where: { userID: USER_ID, invoicefile: { not: null } } }),
  };
  console.log("All-time counts:", counts);
}

// --------------------------------------------------------------------------
// Main
// --------------------------------------------------------------------------
async function main(): Promise<void> {
  let opts: Options;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    if (err instanceof UsageError) {
      if (err.message) console.error(`Error: ${err.message}\n`);
      console.error(USAGE);
      process.exit(err.message ? 1 : 0);
    }
    throw err;
  }
  const { to, wipe } = opts;

  const prisma = makePrisma();
  try {
    await resolveUser(prisma);

    if (opts.addGroups) {
      console.log(
        `Adding groups and shared receipts to ${USER_EMAIL} (${USER_ID}), ` +
          `range ${opts.from ? fmt(opts.from) : "all history"} → ${fmt(to)}`,
      );
      await addGroupsToExisting(prisma, opts.from, to);
      await verify(prisma);
      console.log("\nDone.");
      return;
    }

    // --top-up leaves `from` to the database; up to date already, there is nothing to do.
    const from = opts.from ?? (await topUpFrom(prisma, to));
    if (!from) return;

    console.log(
      `Seeding ${USER_EMAIL} (${USER_ID})\n` +
        `  mode: ${wipe ? "WIPE + rebuild" : "append (non-destructive)"}, range ${fmt(from)} → ${fmt(to)}`,
    );

    if (wipe) {
      console.log("Wiping this account's seeded rows...");
      await wipeAll(prisma);
    }

    const existing = await loadExisting(prisma);
    // The mock account keeps its fixed category IDs, so an append run reuses the ones it holds.
    const owner: SeedOwner = { userId: USER_ID, categoryId: (category) => category.id };
    const { categoryRows, dashboardRows, recurringRows, spendingRows, exceptionalRows } = generate(
      { from, to },
      existing,
      owner,
    );
    console.log(
      `Generated (to insert): categories=${categoryRows.length} dashboards=${dashboardRows.length} ` +
        `recurrings=${recurringRows.length} spendings=${spendingRows.length} exceptionals=${exceptionalRows.length}`,
    );

    // Groups and shared receipts on the fresh spendings (PFA-194): regrouping, no new money.
    const { groups, updates, receipts } = decorateSpendings(
      spendingRows.map((r) => ({
        ID: r.ID as string,
        date: r.date as Date,
        label: r.label as string,
        amount: r.amount as number,
        categoryID: r.categoryID as string | null,
      })),
    );
    const updateByID = new Map(updates.map((u) => [u.ID, u]));
    for (const row of spendingRows) Object.assign(row, updateByID.get(row.ID as string) ?? {});
    console.log(`Decorated: groups=${groups.length} receipts=${receipts.length}`);

    console.log("Inserting...");
    if (categoryRows.length) await prisma.categories.createMany({ data: categoryRows as never });
    if (dashboardRows.length) await prisma.dashboards.createMany({ data: dashboardRows as never });
    if (recurringRows.length) await prisma.recurrings.createMany({ data: recurringRows as never });
    if (exceptionalRows.length) await prisma.exceptionals.createMany({ data: exceptionalRows as never });
    // Groups before their lines: Spendings.groupID references them.
    if (groups.length) {
      await prisma.spendingGroups.createMany({ data: groups.map((g) => ({ ...g, userID: USER_ID })) });
    }
    for (const c of chunk(spendingRows, 500)) {
      await prisma.spendings.createMany({ data: c as never });
    }
    await writeReceipts(USER_ID, receipts);

    await verify(prisma);
    console.log("\nDone.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
