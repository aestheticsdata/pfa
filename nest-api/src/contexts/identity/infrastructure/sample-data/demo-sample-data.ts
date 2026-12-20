import { randomUUID } from "node:crypto";
import type {
  DemoSeedState,
  Existing,
  SeedRange,
  Ymd,
} from "@contexts/identity/infrastructure/sample-data/interfaces/sampleDataTypes";
import { generate, utc } from "@contexts/identity/infrastructure/sample-data/sample-life";

/** Every month's budget in a demo account (PFA-337), already filled in. */
export const DEMO_MONTHLY_BUDGET = 5000;

/** A calendar day as the server's clock reads it. */
export const ymdOf = (date: Date): Ymd => ({ y: date.getFullYear(), m: date.getMonth(), d: date.getDate() });

/** The UTC midnight a `@db.Date` column stores for that day. */
export const dateOf = ({ y, m, d }: Ymd): Date => utc(y, m, d);

/** A `@db.Date` column's day back. */
export const ymdOfStored = (date: Date): Ymd => ({
  y: date.getUTCFullYear(),
  m: date.getUTCMonth(),
  d: date.getUTCDate(),
});

/** At creation: from January 1 of this year up to today, so no day a recruiter opens is empty. */
export const demoSeedRange = (today: Date): SeedRange => {
  const to = ymdOf(today);
  return { from: { y: to.y, m: 0, d: 1 }, to };
};

export const nothingYet = (): Existing => ({
  categoryIDs: new Set(),
  dashboardMonths: new Set(),
  budgetByMonth: new Map(),
  recurringMonths: new Set(),
  exceptionalLabels: new Set(),
});

/**
 * A demo account's sample data over `range` (PFA-337): the mock account's city life
 * (`scripts/seed.ts`), on the account's own categories — every row carries its ID and nothing
 * else's — with a 5,000 € budget every month. What the account already holds (`existing`) is not
 * made again: a month keeps its one budget and one set of recurring charges, however many top-ups
 * run. No groups, no receipt files: nothing on disk to clean up when the account goes.
 */
export function demoSampleData(state: DemoSeedState, range: SeedRange) {
  return generate(range, state.existing, {
    userId: state.userId,
    categoryId: (category) => {
      const id = state.categoryIds.get(category.id) ?? randomUUID();
      state.categoryIds.set(category.id, id);
      return id;
    },
    budgetFor: () => DEMO_MONTHLY_BUDGET,
  });
}
