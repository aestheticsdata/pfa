import type { MailboxLanguage } from "@contexts/identity/domain/interfaces/demoMailboxTypes";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** The host takes an end at most 180 days away: an hour less, for clocks that disagree. */
export const MAILBOX_MAX_LIFE_MS = 180 * DAY_MS - HOUR_MS;

/** An end held back by that limit moves with every minute: it is sent again once a day at most. */
const CAPPED_END_TOLERANCE_MS = DAY_MS;

export const MAILBOX_LANGUAGE = { en: "en", fr: "fr" } as const;

/** What became of a mailbox handed to the demo account's row. */
export const MAILBOX_KEPT = {
  first: "first",
  again: "again",
  /** The account was deleted meanwhile: only the id is kept, for the mailbox to be deleted. */
  accountDeleted: "accountDeleted",
} as const;

export const mailboxLanguage = (language: string | null): MailboxLanguage =>
  language === MAILBOX_LANGUAGE.fr ? MAILBOX_LANGUAGE.fr : MAILBOX_LANGUAGE.en;

/** The account's own end, or the furthest one allowed: an unused demo link never expires. */
export function mailboxEnd(deletesAt: Date | null, now: Date): Date {
  const furthest = now.getTime() + MAILBOX_MAX_LIFE_MS;
  return new Date(Math.min(deletesAt?.getTime() ?? furthest, furthest));
}

/** Whether the end the host was told is no longer the right one. */
export function isMailboxEndStale(told: Date | null, wanted: Date, now: Date): boolean {
  if (!told) return true;
  const isCapped = wanted.getTime() - now.getTime() >= MAILBOX_MAX_LIFE_MS;
  const gap = Math.abs(wanted.getTime() - told.getTime());
  return isCapped ? gap >= CAPPED_END_TOLERANCE_MS : gap > 0;
}
