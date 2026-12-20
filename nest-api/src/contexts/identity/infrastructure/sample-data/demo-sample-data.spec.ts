import {
  DEMO_MONTHLY_BUDGET,
  demoSampleData,
  demoSeedRange,
  nothingYet,
  ymdOf,
} from "@contexts/identity/infrastructure/sample-data/demo-sample-data";
import type { DemoSeedState } from "@contexts/identity/infrastructure/sample-data/interfaces/sampleDataTypes";
import { CATS, monthKey, topUpRange } from "@contexts/identity/infrastructure/sample-data/sample-life";

type SampleRows = ReturnType<typeof demoSampleData>;

const freshState = (userId: string): DemoSeedState => ({ userId, existing: nothingYet(), categoryIds: new Map() });

const dayOf = (date: Date) => date.toISOString().slice(0, 10);
const monthOfRow = (row: Record<string, unknown>) => (row.dateFrom as Date).toISOString().slice(0, 7);

/** What the account holds once `data` is written: the state the next top-up reads back. */
function hold(state: DemoSeedState, data: SampleRows): void {
  const month = (row: Record<string, unknown>) => {
    const date = row.dateFrom as Date;
    return monthKey(date.getUTCFullYear(), date.getUTCMonth());
  };
  for (const row of data.categoryRows) state.existing.categoryIDs.add(row.ID as string);
  for (const row of data.dashboardRows) {
    state.existing.dashboardMonths.add(month(row));
    state.existing.budgetByMonth.set(month(row), Number(row.initialAmount));
  }
  for (const row of data.recurringRows) state.existing.recurringMonths.add(month(row));
  for (const row of data.exceptionalRows) state.existing.exceptionalLabels.add(row.label as string);
}

/** Every calendar day from `from` to `to`, both included, as YYYY-MM-DD. */
function daysBetween(from: string, to: string): string[] {
  const days: string[] = [];
  for (let at = new Date(`${from}T00:00:00Z`); dayOf(at) <= to; at.setUTCDate(at.getUTCDate() + 1))
    days.push(dayOf(at));
  return days;
}

/** PFA-337 — a demo account's sample data: from January 1 to today at creation, topped up at each sign-in. */
describe("demo sample data", () => {
  const CREATED = new Date(2026, 11, 14, 15, 0);
  const state = freshState("demo-user");
  const created = demoSampleData(state, demoSeedRange(CREATED));
  const all = [
    ...created.categoryRows,
    ...created.dashboardRows,
    ...created.recurringRows,
    ...created.spendingRows,
    ...created.exceptionalRows,
  ];

  it("writes every row for the new account, and for it alone", () => {
    expect(all.length).toBeGreaterThan(1000);
    expect(all.every((row) => row.userID === "demo-user")).toBe(true);
  });

  it("gives the account categories of its own, never the mock account's fixed IDs", () => {
    const ids = created.categoryRows.map((row) => row.ID as string);
    expect(ids).toHaveLength(CATS.length);
    expect(ids.some((id) => CATS.some((cat) => cat.id === id))).toBe(false);
    expect(created.spendingRows.every((row) => ids.includes(row.categoryID as string))).toBe(true);

    const other = demoSampleData(freshState("other-user"), demoSeedRange(CREATED)).categoryRows.map((row) => row.ID);
    expect(other.some((id) => ids.includes(id as string))).toBe(false);
  });

  it("seeds every day from January 1 through today, with a 5,000 € budget and recurring charges every month", () => {
    const months = Array.from({ length: 12 }, (_, m) => `2026-${String(m + 1).padStart(2, "0")}`);
    expect(created.dashboardRows.map(monthOfRow)).toEqual(months);
    expect(created.dashboardRows.every((row) => row.initialAmount === DEMO_MONTHLY_BUDGET)).toBe(true);
    expect([...new Set(created.recurringRows.map(monthOfRow))]).toEqual(months);

    const days = new Set(created.spendingRows.map((row) => dayOf(row.date as Date)));
    expect([...days].sort()).toEqual(daysBetween("2026-01-01", "2026-12-14"));
  });

  describe("a sign-in 6 days later", () => {
    const LATER = new Date(2026, 11, 20, 9, 30);
    hold(state, created);
    const range = topUpRange(ymdOf(CREATED), ymdOf(LATER));
    const topUp = range ? demoSampleData(state, range) : null;

    it("adds exactly the missing days", () => {
      expect(range).toEqual({ from: { y: 2026, m: 11, d: 15 }, to: { y: 2026, m: 11, d: 20 } });
      const days = new Set(topUp?.spendingRows.map((row) => dayOf(row.date as Date)));
      expect([...days].sort()).toEqual(daysBetween("2026-12-15", "2026-12-20"));
    });

    it("makes no second budget, recurring charge, category or exceptional, and stays on the account's categories", () => {
      expect(topUp?.dashboardRows).toEqual([]);
      expect(topUp?.recurringRows).toEqual([]);
      expect(topUp?.categoryRows).toEqual([]);
      expect(topUp?.exceptionalRows).toEqual([]);
      const ids = created.categoryRows.map((row) => row.ID);
      expect(topUp?.spendingRows.every((row) => ids.includes(row.categoryID))).toBe(true);
    });

    it("adds nothing at a second sign-in the same day", () => {
      expect(topUpRange(ymdOf(LATER), ymdOf(new Date(2026, 11, 20, 23, 59)))).toBeNull();
    });
  });
});
