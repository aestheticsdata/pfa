import {
  DEMO_LIFETIME_HOURS,
  HOURS_PER_DAY,
  LIFETIME_PRESETS,
  LIFETIME_UNIT,
} from "@components/admin/config/demoAccounts";
import { format, parseISO } from "date-fns";

import type {
  DemoAccountFields,
  DemoAccountFormValues,
  DurationWords,
  FallbackName,
  LifetimeInput,
  LifetimePreset,
} from "@components/admin/interfaces/demoAccountTypes";
import type { DemoAccount } from "@src/schemas/demoAccounts";

const HOUR_MS = 60 * 60 * 1000;

/** "5 j 14 h", "18 h", "3 j" — days and whole hours; under an hour, its own word. */
export const formatHours = (hours: number, words: DurationWords): string => {
  const whole = Math.floor(hours);
  if (whole < 1) return words.lessThanHour;
  const days = Math.floor(whole / HOURS_PER_DAY);
  const rest = whole % HOURS_PER_DAY;
  if (days === 0) return words.hours(rest);
  return rest === 0 ? words.days(days) : `${words.days(days)} ${words.hours(rest)}`;
};

/** Time left until `until`, from `now`; never negative. */
export const formatTimeLeft = (until: Date, now: Date, words: DurationWords): string =>
  formatHours(Math.max(0, (until.getTime() - now.getTime()) / HOUR_MS), words);

/** How much of the lifetime is left, 0–100, for the meter under the time left. */
export const remainingPercent = (account: DemoAccount, now: Date): number => {
  if (!account.deletesAt) return 100;
  const left = parseISO(account.deletesAt).getTime() - now.getTime();
  return Math.min(100, Math.max(0, (left / (account.lifetimeHours * HOUR_MS)) * 100));
};

/** Label, else recipient, else "Démo n° 3 — 20/12": every row stays identifiable. */
export const demoDisplayName = (account: DemoAccount, fallback: FallbackName): string =>
  account.label ?? account.recipientName ?? fallback(account.number, format(parseISO(account.createdAt), "dd/MM"));

/** The quick choice a lifetime matches, or null for a custom one. */
export const presetOf = (hours: number): LifetimePreset | null =>
  (Object.keys(LIFETIME_PRESETS) as LifetimePreset[]).find((key) => LIFETIME_PRESETS[key] === hours) ?? null;

export const toHours = ({ value, unit }: LifetimeInput): number =>
  unit === LIFETIME_UNIT.days ? value * HOURS_PER_DAY : value;

/** Whole days when it divides evenly, hours otherwise. */
export const fromHours = (hours: number): LifetimeInput =>
  hours % HOURS_PER_DAY === 0
    ? { value: hours / HOURS_PER_DAY, unit: LIFETIME_UNIT.days }
    : { value: hours, unit: LIFETIME_UNIT.hours };

export const isValidLifetime = (hours: number): boolean =>
  Number.isInteger(hours) && hours >= DEMO_LIFETIME_HOURS.min && hours <= DEMO_LIFETIME_HOURS.max;

const blankToNull = (value: string): string | null => (value.trim() === "" ? null : value.trim());

/** The form's values as the API takes them: a blank field is "not filled in". */
export const toDemoFields = (values: DemoAccountFormValues): DemoAccountFields => ({
  label: blankToNull(values.label),
  recipientName: blankToNull(values.recipientName),
  linkedinUrl: blankToNull(values.linkedinUrl),
  contactEmail: blankToNull(values.contactEmail),
  notes: blankToNull(values.notes),
  lifetimeHours: values.lifetimeHours,
});

/** An existing account's values, to edit them. */
export const toFormValues = (account: DemoAccount | null): DemoAccountFormValues => ({
  label: account?.label ?? "",
  recipientName: account?.recipientName ?? "",
  linkedinUrl: account?.linkedinUrl ?? "",
  contactEmail: account?.contactEmail ?? "",
  notes: account?.notes ?? "",
  lifetimeHours: account?.lifetimeHours ?? DEMO_LIFETIME_HOURS.default,
});

/** The link on the domain the admin is on — PFA's own: only `/demo/*` and sign-in are public. */
export const demoLinkUrl = (path: string, origin: string = window.location.origin): string =>
  new URL(path, origin).toString();
