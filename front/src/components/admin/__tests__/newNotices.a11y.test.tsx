import { DEMO_NOTICE } from "@components/admin/config/demoActivity";
import UnreadDot from "@components/admin/list/UnreadDot";
import NoticeItem from "@components/admin/notifications/NoticeItem";
import { LocaleProvider } from "@i18n/LocaleContext";
import { expectNoAxeViolations } from "@src/test/a11y/axe";
import { render, screen } from "@testing-library/react";
import { addDays, set } from "date-fns";
import { describe, expect, it } from "vitest";

import type { DemoNotice } from "@src/schemas/demoActivity";

const notice = (over: Partial<DemoNotice>): DemoNotice => ({
  id: "n1",
  demoAccountId: "d1",
  label: "Acme",
  number: 1,
  kind: DEMO_NOTICE.activity,
  startedAt: "2026-12-20T10:00:00Z",
  lastAt: "2026-12-20T10:00:00Z",
  summary: {},
  read: false,
  warning: false,
  ...over,
});

const renderNotice = (item: DemoNotice) =>
  render(
    <LocaleProvider>
      <ul>
        <NoticeItem
          notice={item}
          onOpen={() => {}}
        />
      </ul>
    </LocaleProvider>,
  );

/** PFA-348 — the quota and deletion notices, and the unread dot of a demo account. */
describe("new demo notices", () => {
  it("writes a filled quota out with its limit", async () => {
    renderNotice(notice({ kind: DEMO_NOTICE.quotaFull, summary: { "create.spending": 4 }, warning: true }));
    expect(screen.getByText("Limit reached on “Acme”: creations 4/4")).toBeTruthy();
    await expectNoAxeViolations();
  });

  it("writes an automatic deletion tomorrow with its time", async () => {
    const tomorrow = set(addDays(new Date(), 1), { hours: 16, minutes: 5, seconds: 0, milliseconds: 0 });
    renderNotice(notice({ kind: DEMO_NOTICE.deleteSoon, summary: { deletesAt: tomorrow.getTime() } }));
    expect(screen.getByText("Demo account “Acme”: automatic deletion tomorrow at 16:05")).toBeTruthy();
  });

  it("names the unread dot for a screen reader, and shows nothing once read", () => {
    const { rerender } = render(
      <LocaleProvider>
        <UnreadDot unread />
      </LocaleProvider>,
    );
    expect(screen.getByTestId("demo-unread").textContent).toBe("Unread notification");
    rerender(
      <LocaleProvider>
        <UnreadDot unread={false} />
      </LocaleProvider>,
    );
    expect(screen.queryByTestId("demo-unread")).toBeNull();
  });
});
