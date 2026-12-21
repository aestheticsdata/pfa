import {
  BURST_GAP_MS,
  DELETION_NOTICE_MS,
  DEMO_NOTICE,
  extendBurst,
  isDeletionEve,
  isOpenBurst,
  isWarning,
  noticeKindOf,
  noticeWarns,
  quotaKey,
} from "@contexts/identity/domain/demo-activity";
import { QUOTA_ACTION, QUOTA_ITEM } from "@contexts/identity/domain/demo-quota";
import type { DemoNotice } from "@contexts/identity/domain/interfaces/demoActivityTypes";
import { ACTIVITY_ACTION } from "@shared-kernel/activity-log";

const NOW = new Date("2026-12-20T10:00:00Z");
const burst = (lastAt: Date): DemoNotice => ({
  id: "n1",
  demoAccountId: "d1",
  kind: DEMO_NOTICE.activity,
  startedAt: lastAt,
  lastAt,
  summary: { "created.spending": 1 },
  readAt: NOW,
});

/** PFA-339 — the rules of the admin's notices. */
describe("demo activity notices", () => {
  it("make the first sign-in a notice of its own, keep later sign-ins silent, group the rest", () => {
    expect(noticeKindOf(ACTIVITY_ACTION.firstSignIn)).toBe(DEMO_NOTICE.firstUse);
    expect(noticeKindOf(ACTIVITY_ACTION.signedIn)).toBeNull();
    expect(noticeKindOf(ACTIVITY_ACTION.updated)).toBe(DEMO_NOTICE.activity);
  });

  it("keep a burst open until 15 minutes pass without an action", () => {
    expect(isOpenBurst(burst(new Date(NOW.getTime() - BURST_GAP_MS + 1)), NOW)).toBe(true);
    expect(isOpenBurst(burst(new Date(NOW.getTime() - BURST_GAP_MS)), NOW)).toBe(false);
    expect(isOpenBurst({ ...burst(NOW), kind: DEMO_NOTICE.firstUse }, NOW)).toBe(false);
    expect(isOpenBurst(null, NOW)).toBe(false);
  });

  it("count one more action in the burst and make it unread again", () => {
    const later = new Date(NOW.getTime() + 1000);
    expect(extendBurst(burst(NOW), "created.spending", later)).toMatchObject({
      lastAt: later,
      readAt: null,
      summary: { "created.spending": 2 },
    });
  });

  it("flag quota hits, refused sign-ins and images", () => {
    expect(isWarning({ "created.spending": 3 })).toBe(false);
    expect(isWarning({ "imageUploaded.receipt": 1 })).toBe(true);
    expect(isWarning({ "quotaRefused.spending": 1 })).toBe(true);
    expect(isWarning({ "signInRefused.account": 1 })).toBe(true);
  });

  it("open a burst again after a notice of another kind (PFA-348)", () => {
    expect(isOpenBurst({ ...burst(NOW), kind: DEMO_NOTICE.quotaFull }, NOW)).toBe(false);
  });

  it("flag a filled quota, never a deletion ahead (PFA-348)", () => {
    expect(
      noticeWarns({
        kind: DEMO_NOTICE.quotaFull,
        summary: { [quotaKey(QUOTA_ACTION.create, QUOTA_ITEM.spending)]: 4 },
      }),
    ).toBe(true);
    expect(noticeWarns({ kind: DEMO_NOTICE.deleteSoon, summary: { deletesAt: NOW.getTime() } })).toBe(false);
    expect(quotaKey(QUOTA_ACTION.edit, QUOTA_ITEM.recurring)).toBe("edit.recurring");
  });

  it("call a deletion due within a day, not further, not past, not without a date (PFA-348)", () => {
    expect(isDeletionEve(new Date(NOW.getTime() + DELETION_NOTICE_MS), NOW)).toBe(true);
    expect(isDeletionEve(new Date(NOW.getTime() + 60_000), NOW)).toBe(true);
    expect(isDeletionEve(new Date(NOW.getTime() + DELETION_NOTICE_MS + 1), NOW)).toBe(false);
    expect(isDeletionEve(NOW, NOW)).toBe(false);
    expect(isDeletionEve(null, NOW)).toBe(false);
  });
});
