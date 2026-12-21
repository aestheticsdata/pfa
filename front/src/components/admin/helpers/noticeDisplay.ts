import { DELETES_AT_KEY, DELETION_DAY } from "@components/admin/config/demoActivity";
import { DEMO_QUOTA_ACTION } from "@components/demo/config/demoQuota";
import { addDays, isSameDay } from "date-fns";

import type { DeletionDay, FilledQuota, NoticeMark, QuotaAction } from "@components/admin/interfaces/demoActivityTypes";
import type { DemoUnread } from "@src/schemas/demoActivity";

const QUOTA_ACTIONS = new Set<string>(Object.values(DEMO_QUOTA_ACTION));

/** The quota a quota notice names, read back from its `<quota>.<item>` key (PFA-348). */
export function filledQuotaOf(summary: Record<string, number>): FilledQuota | null {
  for (const [key, max] of Object.entries(summary)) {
    const [action] = key.split(".");
    if (QUOTA_ACTIONS.has(action)) return { action: action as QuotaAction, max };
  }
  return null;
}

/** The date a deletion notice announces, or null when its summary holds none. */
export function deletionDateOf(summary: Record<string, number>): Date | null {
  const at = summary[DELETES_AT_KEY];
  return typeof at === "number" ? new Date(at) : null;
}

/** "today", "tomorrow" or "later", from the reader's own day. */
export function deletionDayOf(deletesAt: Date, now: Date): DeletionDay {
  if (isSameDay(deletesAt, now)) return DELETION_DAY.today;
  if (isSameDay(deletesAt, addDays(now, 1))) return DELETION_DAY.tomorrow;
  return DELETION_DAY.later;
}

/** What the toast keeps of an unread answer: the newest notice, and the count. */
export const noticeMarkOf = (unread: DemoUnread): NoticeMark => ({
  id: unread.latest?.id ?? null,
  count: unread.count,
});

/**
 * A notice the admin was not told of yet: a newer one than last seen, or one more unread (a read
 * burst reopened). A burst growing while still unread is not news: it would toast every poll.
 */
export function isNewNotice(seen: NoticeMark, unread: DemoUnread): boolean {
  if (!unread.latest) return false;
  return unread.latest.id !== seen.id || unread.count > seen.count;
}
