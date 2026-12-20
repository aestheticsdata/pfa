/** Year / month (0-based) / day-of-month. */
export interface Ymd {
  y: number;
  m: number;
  d: number;
}

/** A calendar month: year and 0-based month. */
export interface YearMonth {
  y: number;
  m: number;
}

/** The days to generate, both ends included. */
export interface SeedRange {
  from: Ymd;
  to: Ymd;
}

/**
 * A spending category of the sample life. `id` is the mock account's fixed UUID; another owner
 * (a demo account, PFA-337) maps it to its own through `SeedOwner.categoryId`.
 */
export interface CatDef {
  id: string;
  name: string;
  color: string;
  /** Base fraction of the monthly variable budget. */
  share: number;
  min: number;
  max: number;
  /** Weekend bias: above 1 sharpens the week's rhythm, below 1 softens it. */
  boost: number;
  labels: string[];
}

/** A one-off exceptional, inserted when its date falls in the range. */
export interface ExcDef {
  y: number;
  m: number;
  d: number;
  label: string;
  amount: number;
  categoryName: string;
  categoryColor: string;
  description?: string;
}

/**
 * What the account already holds — drives append decisions. Empty for a fresh account (a wipe, a
 * new demo account), so the same code path generates everything.
 */
export interface Existing {
  categoryIDs: Set<string>;
  dashboardMonths: Set<string>;
  budgetByMonth: Map<string, number>;
  recurringMonths: Set<string>;
  exceptionalLabels: Set<string>;
}

/** Who the generated rows belong to. */
export interface SeedOwner {
  userId: string;
  /** The ID a category gets in this account. */
  categoryId: (category: CatDef) => string;
  /** A fixed monthly budget for this month, instead of the drawn one; undefined keeps the draw. */
  budgetFor?: (month: YearMonth) => number | undefined;
}

/** A demo account's sample data so far (PFA-337): what it holds, and its categories' own IDs. */
export interface DemoSeedState {
  userId: string;
  existing: Existing;
  /** The mock account's fixed category ID → this account's; filled in as new ones are drawn. */
  categoryIds: Map<string, string>;
}
