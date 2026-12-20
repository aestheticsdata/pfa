import { randomUUID } from "node:crypto";
import type {
  CatDef,
  ExcDef,
  Existing,
  SeedOwner,
  SeedRange,
  Ymd,
} from "@contexts/identity/infrastructure/sample-data/interfaces/sampleDataTypes";

/**
 * The sample life `scripts/seed.ts` writes into the local mock account, and every recruiter demo
 * account gets at creation (PFA-337): a coherent city life on ~3500 €/month — monthly budgets,
 * ~12 recurring charges, 14 categories, realistic variable spendings and a few exceptionals.
 * Pure generation: rows out, no database. Who owns the rows (`SeedOwner`) is the caller's.
 *
 * The PRNG is seeded per month, so each month is reproducible on its own.
 */

const CUR = "EUR";

/** Comparable ordinal for a calendar day (m is 0-based). */
export const ord = (y: number, m: number, d: number): number => y * 10000 + m * 100 + d;

export function nextDay(t: Ymd): Ymd {
  const next = new Date(Date.UTC(t.y, t.m, t.d + 1));
  return { y: next.getUTCFullYear(), m: next.getUTCMonth(), d: next.getUTCDate() };
}

/**
 * A top-up (`pnpm seed -- --top-up`, and every demo sign-in, PFA-337): from the day after the last
 * seeded one up to `to`. Null when that day is already past `to` — the account is up to date, so a
 * top-up run twice adds nothing the second time.
 */
export function topUpRange(last: Ymd, to: Ymd): SeedRange | null {
  const from = nextDay(last);
  return ord(from.y, from.m, from.d) > ord(to.y, to.m, to.d) ? null : { from, to };
}

// --------------------------------------------------------------------------
// Deterministic PRNG (reseeded per-month) + helpers
// --------------------------------------------------------------------------
let prngState = 0;
export function reseed(seed: number): void {
  prngState = seed >>> 0;
}
/** mulberry32 step over the shared, reseedable state. */
export function rand(): number {
  prngState |= 0;
  prngState = (prngState + 0x6d2b79f5) | 0;
  let t = Math.imul(prngState ^ (prngState >>> 15), 1 | prngState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
/** Per-month seed — makes each month's data reproducible independently of the range. */
const seedFor = (y: number, m: number): number => ((y * 12 + m) * 2654435761) >>> 0;

const rnd = (lo: number, hi: number): number => lo + (hi - lo) * rand();
const round2 = (n: number): number => Math.round(n * 100) / 100;
const pick = <T>(arr: T[]): T => arr[Math.floor(rand() * arr.length)];
function weightedPick<T>(items: T[], weights: number[]): T {
  const total = weights.reduce((s, w) => s + w, 0);
  let r = rand() * total;
  for (let i = 0; i < items.length; i += 1) {
    r -= weights[i];
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}
/** Clamp to a Decimal(6,2) column: 0.01 .. 9999.99, 2 decimals. */
const money = (n: number): number => round2(Math.min(9999.99, Math.max(0.01, n)));

// --------------------------------------------------------------------------
// UTC date helpers — @db.Date columns are serialized by UTC calendar day,
// so building dates at UTC midnight avoids an off-by-one in Europe/Paris.
// --------------------------------------------------------------------------
export const utc = (y: number, m: number, d: number): Date => new Date(Date.UTC(y, m, d));
const firstOf = (y: number, m: number): Date => utc(y, m, 1);
const lastOf = (y: number, m: number): Date => utc(y, m + 1, 0); // day 0 of next month
const daysIn = (y: number, m: number): number => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
const weekdayOf = (y: number, m: number, d: number): number => utc(y, m, d).getUTCDay(); // 0=Sun..6=Sat
export const monthKey = (y: number, m: number): string => `${y}-${m}`;

function* months(from: Ymd, to: Ymd): Generator<{ y: number; m: number }> {
  let y = from.y;
  let m = from.m;
  while (y < to.y || (y === to.y && m <= to.m)) {
    yield { y, m };
    m += 1;
    if (m > 11) {
      m = 0;
      y += 1;
    }
  }
}

// --------------------------------------------------------------------------
// Category definitions (fixed UUIDs, user-scoped, hex colours ≤ 20 chars)
// share = base fraction of the monthly variable budget; boost = weekend bias.
// --------------------------------------------------------------------------

export const CATS: CatDef[] = [
  {
    id: "a1000000-0000-4000-8000-000000000001",
    name: "Groceries",
    color: "#6DB65B",
    share: 0.27,
    min: 4,
    max: 85,
    boost: 1.0,
    labels: [
      "Corner Shop",
      "Supermarket",
      "Express Market",
      "Health Foods",
      "Lidl",
      "Farmers Market",
      "Frozen Foods",
      "Night Shop",
      "Organic Co-op",
      "Aldi",
    ],
  },
  {
    id: "a1000000-0000-4000-8000-000000000002",
    name: "Restaurants",
    color: "#E8663D",
    share: 0.2,
    min: 12,
    max: 70,
    boost: 1.9,
    labels: [
      "Thai Kitchen",
      "Italian Kitchen",
      "The Diner",
      "Sushi Shop",
      "Burger Joint",
      "Noodle Bar",
      "Deliveroo",
      "Uber Eats",
      "Steakhouse",
      "Pizza Place",
    ],
  },
  {
    id: "a1000000-0000-4000-8000-000000000003",
    name: "Coffee & Drinks",
    color: "#C0894B",
    share: 0.09,
    min: 3,
    max: 28,
    boost: 1.7,
    labels: ["Starbucks", "Coffee House", "The Local Pub", "Corner Bar", "Espresso Bar", "Wine Bar", "Cocktail Lounge"],
  },
  {
    id: "a1000000-0000-4000-8000-000000000004",
    name: "Transport",
    color: "#4A90D9",
    share: 0.05,
    min: 2,
    max: 45,
    boost: 1.0,
    labels: ["Metro top-up", "Uber", "Taxi", "Bike share", "Commuter train", "Trainline", "Bolt"],
  },
  {
    id: "a1000000-0000-4000-8000-000000000005",
    name: "Leisure",
    color: "#9B59B6",
    share: 0.07,
    min: 8,
    max: 120,
    boost: 1.6,
    labels: [
      "Cinema",
      "Arthouse Cinema",
      "Concert tickets",
      "Art museum",
      "Theatre",
      "Bowling",
      "Escape room",
      "Steam",
    ],
  },
  {
    id: "a1000000-0000-4000-8000-000000000006",
    name: "Shopping",
    color: "#E84393",
    share: 0.09,
    min: 15,
    max: 260,
    boost: 1.3,
    labels: [
      "Zara",
      "Uniqlo",
      "H&M",
      "Mango",
      "Electronics Store",
      "Decathlon",
      "Department Store",
      "Zalando",
      "Nike Store",
    ],
  },
  {
    id: "a1000000-0000-4000-8000-000000000007",
    name: "Health",
    color: "#2ECC71",
    share: 0.04,
    min: 6,
    max: 90,
    boost: 0.5,
    labels: ["Pharmacy", "GP visit", "Optician", "Lab tests", "Physio", "Dentist"],
  },
  {
    id: "a1000000-0000-4000-8000-000000000008",
    name: "Home",
    color: "#16A085",
    share: 0.05,
    min: 5,
    max: 190,
    boost: 1.1,
    labels: ["IKEA", "Hardware Store", "Zara Home", "Appliance Store", "Furniture Store", "Garden Centre", "Amazon"],
  },
  {
    id: "a1000000-0000-4000-8000-000000000009",
    name: "Travel",
    color: "#F39C12",
    share: 0.03,
    min: 20,
    max: 380,
    boost: 1.0,
    labels: ["High-speed train", "Airbnb", "Booking.com", "BlaBlaCar", "FlixBus", "Trainline"],
  },
  {
    id: "a1000000-0000-4000-8000-000000000010",
    name: "Beauty",
    color: "#FD79A8",
    share: 0.03,
    min: 8,
    max: 90,
    boost: 1.2,
    labels: ["Hairdresser", "Beauty salon", "Sephora", "Perfumery", "Nail bar", "Barber"],
  },
  {
    id: "a1000000-0000-4000-8000-000000000011",
    name: "Gifts",
    color: "#E74C3C",
    share: 0.03,
    min: 10,
    max: 150,
    boost: 1.2,
    labels: ["Amazon", "Bookshop", "Gift Shop", "Florist", "Toy Shop"],
  },
  {
    id: "a1000000-0000-4000-8000-000000000012",
    name: "Sport",
    color: "#1ABC9C",
    share: 0.02,
    min: 5,
    max: 120,
    boost: 1.1,
    labels: ["Decathlon", "Nike", "Swimming pool", "Climbing session", "Yoga studio"],
  },
  {
    id: "a1000000-0000-4000-8000-000000000013",
    name: "Subscriptions",
    color: "#34495E",
    share: 0.02,
    min: 3,
    max: 60,
    boost: 1.0,
    labels: ["App Store", "Google One", "PlayStation Plus", "Kindle", "The Guardian", "Audible"],
  },
  {
    id: "a1000000-0000-4000-8000-000000000014",
    name: "Bank",
    color: "#7F8C8D",
    share: 0.01,
    min: 2,
    max: 40,
    boost: 1.0,
    labels: ["Bank fees", "ATM withdrawal", "Transfer fee", "Card fee"],
  },
];

// --------------------------------------------------------------------------
// Recurring definitions (one row per active month). Rent handled separately
// (light year-over-year drift). start = first month the charge is active.
// --------------------------------------------------------------------------
interface RecDef {
  label: string;
  amount: number;
  start?: { y: number; m: number };
}
const RECURRINGS: RecDef[] = [
  { label: "Metro pass", amount: 86.4 },
  { label: "Electricity", amount: 78 },
  { label: "Home internet", amount: 29.99 },
  { label: "Mobile plan", amount: 19.99 },
  { label: "Home insurance", amount: 14.5 },
  { label: "Health insurance", amount: 42 },
  { label: "Netflix", amount: 13.49 },
  { label: "Spotify", amount: 10.99 },
  { label: "Basic-Fit", amount: 29.99, start: { y: 2024, m: 5 } }, // gym from 2024-06
  { label: "iCloud+", amount: 2.99 },
  { label: "Amazon Prime", amount: 6.99 },
];
const rentForYear = (y: number): number => ({ 2023: 1180, 2024: 1210, 2025: 1250, 2026: 1290 })[y] ?? 1290;

// --------------------------------------------------------------------------
// Exceptionals (inserted when their date falls in the requested range and the
// account doesn't already have one with the same label).
// amount is Decimal(10,2) so no cap concern. categoryName ≤ 50, colour ≤ 20.
// --------------------------------------------------------------------------
export const EXCEPTIONALS: ExcDef[] = [
  {
    y: 2023,
    m: 7,
    d: 14,
    label: "Holiday in Greece",
    amount: 1450,
    categoryName: "Travel",
    categoryColor: "#F39C12",
    description: "Flights + hotel, Santorini",
  },
  {
    y: 2024,
    m: 6,
    d: 20,
    label: "Holiday in Portugal",
    amount: 1650,
    categoryName: "Travel",
    categoryColor: "#F39C12",
    description: "Lisbon + Porto",
  },
  { y: 2024, m: 10, d: 28, label: "New smartphone", amount: 1090, categoryName: "Shopping", categoryColor: "#E84393" },
  {
    y: 2025,
    m: 4,
    d: 16,
    label: "Dental work",
    amount: 640,
    categoryName: "Health",
    categoryColor: "#2ECC71",
    description: "A crown",
  },
  {
    y: 2025,
    m: 8,
    d: 12,
    label: "Sofa + living-room furniture",
    amount: 1290,
    categoryName: "Home",
    categoryColor: "#16A085",
  },
  {
    y: 2026,
    m: 0,
    d: 18,
    label: "Ski week in the Alps",
    amount: 1150,
    categoryName: "Travel",
    categoryColor: "#F39C12",
    description: "A week in Chamonix",
  },
];

/**
 * The labels the exceptionals above carried until 2026-09-29, when the dataset went from French
 * to English. `--wipe` clears these too, so an account seeded before then is rebuilt in English
 * rather than left holding both — the wipe keeps every exceptional it does not recognise as its own.
 */
export const FORMER_EXCEPTIONAL_LABELS = [
  "Vacances Grèce",
  "Vacances Portugal",
  "Nouveau smartphone",
  "Soins dentaires",
  "Canapé + meubles salon",
  "Séjour ski Alpes",
];

// --------------------------------------------------------------------------
// Seasonality
// --------------------------------------------------------------------------
/** Overall variable-spend multiplier for a month (0-based). */
function seasonalFactor(m: number): number {
  if (m === 11) return 1.18; // December — gifts, restaurants
  if (m === 6 || m === 7) return 1.12; // July/August — travel, going out
  if (m === 0) return 0.94; // January — post-holidays calm
  return 1.0;
}
/** Per-category seasonal share multipliers (before re-normalisation). */
function seasonalShareMult(name: string, m: number): number {
  if (m === 11 && name === "Gifts") return 3.2;
  if (m === 11 && name === "Restaurants") return 1.4;
  if (m === 0 && name === "Shopping") return 1.6; // winter sales
  if (m === 6 && name === "Shopping") return 1.5; // summer sales
  if ((m === 6 || m === 7) && name === "Travel") return 2.2;
  if ((m === 6 || m === 7) && name === "Leisure") return 1.4;
  return 1.0;
}

/**
 * The week's rhythm, Sunday first: how much a day of the week draws spending against the others.
 * Monday to Thursday stay in, Friday goes out, Saturday is the big day — the week's shop, a
 * dinner, a bar — and Sunday a lighter one. The statistics page's weekday chart shows it: against
 * the demo's weekly ceiling (front/e2e/demo/demo.setup.ts), the quiet days sit under their
 * seventh of it and the weekend runs over — orange, and red at the tip of Saturday.
 */
const WEEK_RHYTHM = [1.4, 0.55, 0.55, 0.55, 0.6, 1.4, 2.6];

/**
 * What a day with nothing else spends on — groceries or a drink far more often than a ride, so an
 * empty weekday does not come out as the same cheap Uber week after week.
 */
const QUIET_DAY = CATS.filter((c) => ["Groceries", "Coffee & Drinks", "Transport"].includes(c.name));
const QUIET_DAY_WEIGHTS = [5, 3, 1];
/** No day of a city life goes by on a single line. */
const MIN_PER_DAY = 2;

/**
 * The everyday habits the category fill alone never produces: the week's rhythm pulls most
 * spending to the weekend, which left Monday to Thursday with a single filler line. Each habit
 * rolls once per eligible day; what it spends is taken off its category's share before the fill,
 * so the monthly totals keep their shape.
 */
interface HabitDef {
  category: string;
  chance: number;
  min: number;
  max: number;
  /** Days of the week it can happen on, Sunday = 0. */
  days: number[];
  labels: string[];
}
const WORKDAYS = [1, 2, 3, 4, 5];
const WEEKEND = [0, 6];
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
const HABITS: HabitDef[] = [
  {
    category: "Coffee & Drinks",
    chance: 0.85,
    min: 2.4,
    max: 5.8,
    days: WORKDAYS,
    labels: ["Coffee House", "Espresso Bar", "Starbucks", "Coffee cart", "Bakery cafe"],
  },
  {
    category: "Restaurants",
    chance: 0.65,
    min: 7.5,
    max: 15.5,
    days: WORKDAYS,
    labels: [
      "Pret A Manger",
      "Sandwich Bar",
      "Office canteen",
      "Salad Bar",
      "Falafel stand",
      "Banh mi shop",
      "Poke Bowl",
    ],
  },
  {
    category: "Coffee & Drinks",
    chance: 0.3,
    min: 4,
    max: 14,
    days: [4, 5],
    labels: ["After-work drinks", "The Local Pub", "Corner Bar", "Wine Bar"],
  },
  {
    category: "Coffee & Drinks",
    chance: 0.55,
    min: 3.5,
    max: 18,
    days: WEEKEND,
    labels: ["Brunch cafe", "Coffee House", "Bakery cafe", "Juice bar"],
  },
  {
    category: "Groceries",
    chance: 0.55,
    min: 2.5,
    max: 19,
    days: EVERY_DAY,
    labels: ["Corner Shop", "Express Market", "Night Shop", "Bakery", "Fruit stall", "Butcher", "Cheese shop"],
  },
  {
    category: "Groceries",
    chance: 0.4,
    min: 1.2,
    max: 4.5,
    days: WORKDAYS,
    labels: ["Bakery", "Vending machine", "Newsagent", "Snack bar"],
  },
  {
    category: "Transport",
    chance: 0.22,
    min: 1.9,
    max: 16,
    days: EVERY_DAY,
    labels: ["Bike share", "Metro ticket", "Bus ticket", "Uber", "Bolt", "Taxi", "E-scooter"],
  },
];

/**
 * Pick a day from `days` along the week's rhythm, which a category's `boost` sharpens (above 1:
 * restaurants, bars) or softens (below 1: health).
 */
/** One generated spending: its day, category, amount, and the labels to pick from (the category's by default). */
interface GeneratedSpending {
  day: number;
  cat: CatDef;
  amt: number;
  labels?: string[];
}

/** The days of one month a spending may fall on. */
interface MonthDays {
  y: number;
  m: number;
  days: number[];
}

function pickDay({ y, m, days }: MonthDays, boost: number): number {
  const at = (): number => days[Math.floor(rand() * days.length)];
  if (days.length === 1) return days[0];
  const weight = (d: number): number => WEEK_RHYTHM[weekdayOf(y, m, d)] ** boost;
  const top = Math.max(...days.map(weight));
  for (let i = 0; i < 32; i += 1) {
    const d = at();
    if (rand() * top <= weight(d)) return d;
  }
  return at();
}

// --------------------------------------------------------------------------
// Generation
// --------------------------------------------------------------------------
/** One row to insert, keyed by its Prisma column names. */
type Row = Record<string, unknown>;

export function generate(
  { from, to }: SeedRange,
  existing: Existing,
  owner: SeedOwner,
): {
  categoryRows: Row[];
  dashboardRows: Row[];
  recurringRows: Row[];
  spendingRows: Row[];
  exceptionalRows: Row[];
} {
  const categoryRows: Row[] = CATS.filter((c) => !existing.categoryIDs.has(owner.categoryId(c))).map((c) => ({
    ID: owner.categoryId(c),
    userID: owner.userId,
    name: c.name,
    color: c.color,
  }));
  const dashboardRows: Row[] = [];
  const recurringRows: Row[] = [];
  const spendingRows: Row[] = [];

  for (const { y, m } of months(from, to)) {
    reseed(seedFor(y, m));
    const dim = daysIn(y, m);
    const key = monthKey(y, m);

    // Day window this run covers for this month, honoring day-level endpoints.
    const monthFromDay = y === from.y && m === from.m ? from.d : 1;
    const monthToDay = y === to.y && m === to.m ? Math.min(to.d, dim) : dim;

    // --- Monthly budget: reuse the stored one, else pick + create the dashboard ---
    let budget = existing.budgetByMonth.get(key);
    if (budget === undefined) {
      budget = weightedPick([3300, 3400, 3500, 3600], [1, 2, 5, 2]);
      const ceiling = weightedPick([450, 500, 550], [2, 3, 2]);
      // Drawn first either way, so a fixed budget leaves the rest of the month's draws unchanged.
      budget = owner.budgetFor?.({ y, m }) ?? budget;
      dashboardRows.push({
        ID: randomUUID(),
        userID: owner.userId,
        dateFrom: firstOf(y, m),
        dateTo: lastOf(y, m),
        initialAmount: money(budget),
        initialCeiling: money(ceiling),
      });
    }

    // --- Recurrings (full month): deterministic active set; rows only if missing ---
    const active: { label: string; amount: number }[] = [{ label: "Rent", amount: rentForYear(y) }];
    for (const r of RECURRINGS) {
      if (r.start && (y < r.start.y || (y === r.start.y && m < r.start.m))) continue;
      active.push({ label: r.label, amount: r.amount });
    }
    const recTotal = active.reduce((s, r) => s + r.amount, 0);
    if (!existing.recurringMonths.has(key)) {
      for (const r of active) {
        recurringRows.push({
          ID: randomUUID(),
          userID: owner.userId,
          dateFrom: firstOf(y, m),
          dateTo: lastOf(y, m),
          itemType: "recurring",
          label: r.label,
          amount: money(r.amount),
          currency: CUR,
          invoicefile: null,
        });
      }
    }

    // --- Variable spendings ---
    // Always generate for every day in the requested window and ADD them, no
    // matter what the month already holds. Overlaps are intended: re-running a
    // range simply piles on more spendings (kept deliberately simple).
    const targetDays: number[] = [];
    for (let d = monthFromDay; d <= monthToDay; d += 1) targetDays.push(d);

    // Aim for total (fixed + variable) at 86-100% of budget on normal months;
    // the seasonal factor pushes Dec/summer over budget. The /1.1 compensates
    // for the fill loop's tendency to overshoot each category target slightly.
    const targetRatio = rnd(0.86, 1.0) * seasonalFactor(m);
    const desiredTotal = budget * targetRatio;
    // Full-month variable target, scaled to the number of days in the window.
    const variableTarget = (Math.max(300, (desiredTotal - recTotal) / 1.1) * targetDays.length) / dim;

    // Seasonally-adjusted, re-normalised category shares.
    const adjShares = CATS.map((c) => c.share * seasonalShareMult(c.name, m));
    const shareSum = adjShares.reduce((s, v) => s + v, 0);

    const dayCount = new Map<number, number>();
    const addSpending = ({ day, cat, amt, labels = cat.labels }: GeneratedSpending): void => {
      spendingRows.push({
        ID: randomUUID(),
        userID: owner.userId,
        date: utc(y, m, day),
        itemType: "spending",
        label: pick(labels),
        amount: amt,
        categoryID: owner.categoryId(cat),
        currency: CUR,
        invoicefile: null,
      });
      dayCount.set(day, (dayCount.get(day) ?? 0) + 1);
    };

    // Habits first, so the fill below only tops each category up to its share.
    const habitSpent = new Map<string, number>();
    for (const day of targetDays) {
      const weekday = weekdayOf(y, m, day);
      for (const habit of HABITS) {
        if (!habit.days.includes(weekday)) continue;
        if (rand() >= habit.chance) continue;
        const cat = CATS.find((c) => c.name === habit.category) as CatDef;
        const amt = money(rnd(habit.min, habit.max));
        addSpending({ day, cat, amt, labels: habit.labels });
        habitSpent.set(cat.name, (habitSpent.get(cat.name) ?? 0) + amt);
      }
    }

    CATS.forEach((cat, i) => {
      const catTarget = variableTarget * (adjShares[i] / shareSum) * rnd(0.8, 1.2) - (habitSpent.get(cat.name) ?? 0);
      let spent = 0;
      let guard = 0;
      while (spent < catTarget && guard < 80) {
        guard += 1;
        // Skew toward the low end → many small everyday purchases, few large ones.
        const amt = money(cat.min + (cat.max - cat.min) * rand() ** 2.6);
        if (spent + amt > catTarget * 1.2 && (spent > 0 || catTarget <= 0)) break;
        addSpending({ day: pickDay({ y, m, days: targetDays }, cat.boost), cat, amt });
        spent += amt;
      }
    });

    // Guarantee every day in the window gets at least MIN_PER_DAY spendings — small ones: a quiet
    // day is a coffee, a few groceries, now and then a ticket, and stays quiet in the week's rhythm.
    for (const day of targetDays) {
      for (let n = dayCount.get(day) ?? 0; n < MIN_PER_DAY; n += 1) {
        const cat = weightedPick(QUIET_DAY, QUIET_DAY_WEIGHTS);
        addSpending({ day, cat, amt: money(cat.min + (cat.max - cat.min) * 0.35 * rand()) });
      }
    }
  }

  const exceptionalRows: Row[] = EXCEPTIONALS.filter(
    (e) => ord(e.y, e.m, e.d) >= ord(from.y, from.m, from.d) && ord(e.y, e.m, e.d) <= ord(to.y, to.m, to.d),
  )
    .filter((e) => !existing.exceptionalLabels.has(e.label))
    .map((e) => ({
      ID: randomUUID(),
      userID: owner.userId,
      date: utc(e.y, e.m, e.d),
      itemType: "exceptional",
      label: e.label,
      description: e.description ?? null,
      amount: round2(e.amount),
      currency: CUR,
      categoryName: e.categoryName,
      categoryColor: e.categoryColor,
      invoicefile: null,
    }));

  return { categoryRows, dashboardRows, recurringRows, spendingRows, exceptionalRows };
}
