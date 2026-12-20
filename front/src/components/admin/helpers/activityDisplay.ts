import {
  ACTIVITY_ACTION,
  ACTIVITY_SUBJECT,
  AMOUNT_KEYS,
  DAY_KEYS,
  SIGN_IN_METHOD,
} from "@components/admin/config/demoActivity";
import { format, parseISO } from "date-fns";

import type {
  ActivityAction,
  ActivityChange,
  ActivityCounts,
  ActivityDay,
  ActivitySubject,
  SummaryPart,
  ValueFormat,
} from "@components/admin/interfaces/demoActivityTypes";
import type { DemoActivityEntry } from "@src/schemas/demoActivity";

type Value = string | number | boolean | null;

const ACTIONS = new Set<string>(Object.values(ACTIVITY_ACTION));
const SUBJECTS = new Set<string>(Object.values(ACTIVITY_SUBJECT));
const SESSION_STARTS = new Set<string>([ACTIVITY_ACTION.firstSignIn, ACTIVITY_ACTION.signedIn]);

/** The log by local day, oldest day and entry first, as the API sends it. */
export function groupByDay(entries: DemoActivityEntry[]): ActivityDay[] {
  const days: ActivityDay[] = [];
  for (const entry of entries) {
    const day = format(parseISO(entry.at), "yyyy-MM-dd");
    const last = days.at(-1);
    if (last?.day === day) last.entries.push(entry);
    else days.push({ day, entries: [entry] });
  }
  return days;
}

/** A value written out: an amount in the locale, a day as a date, a flag as yes / no. */
export function formatValue(key: string, value: Value, fmt: ValueFormat): string | null {
  if (value === null || value === "") return null;
  if (typeof value === "boolean") return value ? fmt.yes : fmt.no;
  if (AMOUNT_KEYS.includes(key) && !Number.isNaN(Number(value))) return fmt.amount(Number(value));
  if (DAY_KEYS.includes(key) && typeof value === "string") return fmt.day(value);
  return String(value);
}

/**
 * What an entry changed, field by field: for an edit only the fields that moved, for a creation
 * what it holds, for a deletion what it held. The label is the entry's title already.
 */
export function changesOf(entry: DemoActivityEntry, fmt: ValueFormat): ActivityChange[] {
  const before = entry.before ?? {};
  const after = entry.after ?? {};
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  return keys.flatMap((key) => {
    const was = key in before ? formatValue(key, before[key], fmt) : null;
    const is = key in after ? formatValue(key, after[key], fmt) : null;
    if (was === is) return [];
    if (key === "label" && entry.action !== ACTIVITY_ACTION.updated) return [];
    return [{ key, before: was, after: is }];
  });
}

/** The sign-in method of a sign-in entry, or null. */
export const signInMethodOf = (entry: DemoActivityEntry): string | null => {
  const method = entry.after?.method;
  return method === SIGN_IN_METHOD.link || method === SIGN_IN_METHOD.password ? method : null;
};

/** A burst's counts, from its `<action>.<subject>` keys; an unknown key is skipped. */
export function summaryParts(summary: Record<string, number>): SummaryPart[] {
  return Object.entries(summary).flatMap(([key, count]) => {
    const [action, subject] = key.split(".");
    return ACTIONS.has(action) && SUBJECTS.has(subject)
      ? [{ action: action as ActivityAction, subject: subject as ActivitySubject, count }]
      : [];
  });
}

/** The activity screen's tiles: actions, sessions, and the visitor's creations / edits / deletions. */
export function countsOf(entries: DemoActivityEntry[]): ActivityCounts {
  const count = (actions: string[]) => entries.filter((entry) => actions.includes(entry.action)).length;
  return {
    actions: entries.filter((entry) => !SESSION_STARTS.has(entry.action)).length,
    sessions: count([ACTIVITY_ACTION.firstSignIn, ACTIVITY_ACTION.signedIn]),
    created: count([ACTIVITY_ACTION.created, ACTIVITY_ACTION.merged, ACTIVITY_ACTION.copied]),
    updated: count([ACTIVITY_ACTION.updated, ACTIVITY_ACTION.ungrouped]),
    deleted: count([ACTIVITY_ACTION.deleted]),
  };
}
