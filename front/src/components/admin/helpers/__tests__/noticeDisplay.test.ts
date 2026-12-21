import { DELETION_DAY, DEMO_NOTICE } from "@components/admin/config/demoActivity";
import {
  deletionDateOf,
  deletionDayOf,
  filledQuotaOf,
  isNewNotice,
  noticeMarkOf,
} from "@components/admin/helpers/noticeDisplay";
import { DEMO_QUOTA_ACTION } from "@components/demo/config/demoQuota";
import { describe, expect, it } from "vitest";

import type { DemoNotice, DemoUnread } from "@src/schemas/demoActivity";

const notice = (id: string): DemoNotice => ({
  id,
  demoAccountId: "d1",
  label: "Acme",
  number: 1,
  kind: DEMO_NOTICE.activity,
  startedAt: "2026-12-20T10:00:00Z",
  lastAt: "2026-12-20T10:00:00Z",
  summary: { "created.spending": 1 },
  read: false,
  warning: false,
});

const unread = (count: number, latest: DemoNotice | null): DemoUnread => ({ count, warning: false, latest });

/** PFA-348 — reading the new notices back, and when the in-app toast speaks. */
describe("notice display", () => {
  it("reads a filled quota from its `<quota>.<item>` key", () => {
    expect(filledQuotaOf({ "create.spending": 4 })).toEqual({ action: DEMO_QUOTA_ACTION.create, max: 4 });
    expect(filledQuotaOf({ "image.receipt": 3 })).toEqual({ action: DEMO_QUOTA_ACTION.image, max: 3 });
    expect(filledQuotaOf({ "created.spending": 2 })).toBeNull();
  });

  it("reads a deletion date back from epoch milliseconds", () => {
    const at = new Date(2026, 11, 21, 16, 5);
    expect(deletionDateOf({ deletesAt: at.getTime() })).toEqual(at);
    expect(deletionDateOf({})).toBeNull();
  });

  it("names the deletion's day from the reader's own day", () => {
    const now = new Date(2026, 11, 20, 23, 0);
    expect(deletionDayOf(new Date(2026, 11, 20, 23, 30), now)).toBe(DELETION_DAY.today);
    expect(deletionDayOf(new Date(2026, 11, 21, 16, 5), now)).toBe(DELETION_DAY.tomorrow);
    expect(deletionDayOf(new Date(2026, 11, 22, 9, 0), now)).toBe(DELETION_DAY.later);
  });

  it("toasts a newer notice, or one more unread, never the same burst growing", () => {
    const seen = noticeMarkOf(unread(1, notice("n1")));
    expect(seen).toEqual({ id: "n1", count: 1 });
    expect(isNewNotice(seen, unread(1, notice("n1")))).toBe(false);
    expect(isNewNotice(seen, unread(2, notice("n2")))).toBe(true);
    expect(isNewNotice({ id: "n1", count: 0 }, unread(1, notice("n1")))).toBe(true);
    expect(isNewNotice(seen, unread(0, null))).toBe(false);
    expect(isNewNotice(noticeMarkOf(unread(0, null)), unread(1, notice("n1")))).toBe(true);
  });
});
