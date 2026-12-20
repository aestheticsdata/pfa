import type { DemoNotice, DemoNoticeKind, NoticeSummary } from "@contexts/identity/domain/interfaces/demoActivityTypes";
import { ACTIVITY_ACTION } from "@shared-kernel/activity-log";
import type { ActivityAction, ActivitySubject } from "@shared-kernel/interfaces/sharedKernelTypes";

/** What the admin is told of (PFA-339): a demo account's first use, then its bursts of actions. */
export const DEMO_NOTICE = {
  firstUse: "firstUse",
  activity: "activity",
} as const;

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
