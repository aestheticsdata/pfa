import {
  isMailboxEndStale,
  MAILBOX_MAX_LIFE_MS,
  mailboxEnd,
  mailboxLanguage,
} from "@contexts/identity/domain/demo-mailbox";

const NOW = new Date("2026-12-20T10:00:00Z");
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const later = (ms: number) => new Date(NOW.getTime() + ms);

/** PFA-351 — when a demo account's mailbox ends, and when its host has to be told. */
describe("demo mailbox end", () => {
  it("is the account's own end, held under the host's 180 days", () => {
    expect(mailboxEnd(later(7 * DAY), NOW)).toEqual(later(7 * DAY));
    for (const far of [null, later(180 * DAY), later(400 * DAY)]) {
      const end = mailboxEnd(far, NOW);
      expect(end).toEqual(later(MAILBOX_MAX_LIFE_MS));
      expect(end.getTime()).toBeLessThan(later(180 * DAY).getTime());
    }
  });

  it("is stale as soon as an exact end moved, whichever way", () => {
    const wanted = later(7 * DAY);
    expect(isMailboxEndStale(wanted, wanted, NOW)).toBe(false);
    expect(isMailboxEndStale(later(7 * DAY + 1), wanted, NOW)).toBe(true);
    expect(isMailboxEndStale(later(6 * DAY), wanted, NOW)).toBe(true);
    expect(isMailboxEndStale(null, wanted, NOW)).toBe(true);
  });

  it("is stale after a day only when the limit holds it back", () => {
    const wanted = mailboxEnd(null, NOW);
    expect(isMailboxEndStale(new Date(wanted.getTime() - HOUR), wanted, NOW)).toBe(false);
    expect(isMailboxEndStale(new Date(wanted.getTime() - DAY), wanted, NOW)).toBe(true);
  });

  it("speaks French to a French account, English to any other", () => {
    expect([mailboxLanguage("fr"), mailboxLanguage("en"), mailboxLanguage(null)]).toEqual(["fr", "en", "en"]);
  });
});
