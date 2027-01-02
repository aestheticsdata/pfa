import type { DemoAccountState } from "@contexts/identity/domain/interfaces/demoAccountTypes";

/** What Keepsake's answer means for the news it was given (PFA-358). */
export const KEEPSAKE_OUTCOME = {
  taken: "taken",
  /** The news itself is wrong: sent again, it would be refused again. */
  wrongNews: "wrongNews",
  /** Only the owner can give another key. */
  wrongKey: "wrongKey",
  tooMany: "tooMany",
  /** Silent or broken: later. */
  later: "later",
} as const;

/** Whose account it is, as the admin's list says it. */
export const nameForKeepsake = ({ label, recipientName, number }: DemoAccountState): string =>
  label ?? recipientName ?? `PFA demo #${number}`;

/**
 * The moment of a change, always later than the one before: two changes in one millisecond, or a clock
 * that went back, would make Keepsake take the newest news for an old one.
 */
export const nextMoment = (last: Date | null, now: Date): Date =>
  new Date(Math.max(now.getTime(), last ? last.getTime() + 1 : 0));
