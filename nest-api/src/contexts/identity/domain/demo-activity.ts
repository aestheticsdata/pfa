import type { DemoNotice, DemoNoticeKind, NoticeSummary } from "@contexts/identity/domain/interfaces/demoActivityTypes";
import type { QuotaAction, QuotaItem } from "@contexts/identity/domain/interfaces/demoQuotaTypes";
import { ACTIVITY_ACTION } from "@shared-kernel/activity-log";
import type { ActivityAction, ActivitySubject } from "@shared-kernel/interfaces/sharedKernelTypes";

/**
 * What the admin is told of (PFA-339): a demo account's first use, then its bursts of actions; a
 * quota it filled, and its automatic deletion the day before (PFA-348). Ten characters at most: the
 * column's width.
 */
export const DEMO_NOTICE = {
  firstUse: "firstUse",
  activity: "activity",
  quotaFull: "quotaFull",
  deleteSoon: "deleteSoon",
} as const;

/** The deletion notice comes this long before the account's automatic deletion, at the latest. */
export const DELETION_NOTICE_MS = 24 * 60 * 60 * 1000;

/** The key a deletion notice's summary holds its date under, in epoch milliseconds. */
export const DELETES_AT_KEY = "deletesAt";

/** A burst of actions closes after this long without a new one: the next action opens another notice. */
export const BURST_GAP_MS = 15 * 60 * 1000;

/** The newest notices the admin's list shows. */
export const NOTICE_LIST_LIMIT = 50;

/** Actions the admin should look at before anything else: a quota hit, a refused sign-in, an image. */
const WARNING_ACTIONS: readonly ActivityAction[] = [
  ACTIVITY_ACTION.quotaRefused,
  ACTIVITY_ACTION.signInRefused,
  ACTIVITY_ACTION.imageUploaded,
];

/** A plain sign-in is logged but tells the admin nothing new: only the first one is a notice. */
const SILENT_ACTIONS: readonly ActivityAction[] = [ACTIVITY_ACTION.signedIn];

/** "created.spending": how a burst counts its actions. */
export const summaryKey = (action: ActivityAction, subject: ActivitySubject): string => `${action}.${subject}`;

const actionOfKey = (key: string): string => key.split(".")[0];

export const isWarning = (summary: NoticeSummary): boolean =>
  Object.keys(summary).some((key) => (WARNING_ACTIONS as readonly string[]).includes(actionOfKey(key)));

/** A notice to look at first: a filled quota, or a burst holding a quota hit, a refused sign-in, an image. */
export const noticeWarns = (notice: Pick<DemoNotice, "kind" | "summary">): boolean =>
  notice.kind === DEMO_NOTICE.quotaFull || isWarning(notice.summary);

/** "create.spending": the quota a quota notice names, keyed like a burst's summary (PFA-348). */
export const quotaKey = (quota: QuotaAction, item: QuotaItem): string => `${quota}.${item}`;

/** Due for its deletion notice: still in use, and deleted automatically within {@link DELETION_NOTICE_MS}. */
export const isDeletionEve = (deletesAt: Date | null, now: Date): deletesAt is Date =>
  deletesAt !== null &&
  deletesAt.getTime() > now.getTime() &&
  deletesAt.getTime() - now.getTime() <= DELETION_NOTICE_MS;

/** A notice of one moment, unread: a filled quota, or an automatic deletion ahead (PFA-348). */
export const momentNotice = (
  base: Pick<DemoNotice, "id" | "demoAccountId" | "kind" | "summary">,
  now: Date,
): DemoNotice => ({
  ...base,
  startedAt: now,
  lastAt: now,
  readAt: null,
});

/** Which notice an action belongs to: none, a first-use notice, or the account's current burst. */
export function noticeKindOf(action: ActivityAction): DemoNoticeKind | null {
  if (SILENT_ACTIONS.includes(action)) return null;
  return action === ACTIVITY_ACTION.firstSignIn ? DEMO_NOTICE.firstUse : DEMO_NOTICE.activity;
}

/** The burst still open at `now`: its last action less than {@link BURST_GAP_MS} ago. */
export const isOpenBurst = (notice: DemoNotice | null, now: Date): notice is DemoNotice =>
  notice !== null && notice.kind === DEMO_NOTICE.activity && now.getTime() - notice.lastAt.getTime() < BURST_GAP_MS;

/** The burst with one more action: counted, moved to `now`, and unread again. */
export function extendBurst(notice: DemoNotice, key: string, now: Date): DemoNotice {
  return {
    ...notice,
    lastAt: now,
    readAt: null,
    summary: { ...notice.summary, [key]: (notice.summary[key] ?? 0) + 1 },
  };
}
