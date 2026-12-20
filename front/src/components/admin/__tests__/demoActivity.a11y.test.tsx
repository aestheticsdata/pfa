import { ROLE } from "@auth/config/roles";
import { AuthProvider } from "@auth/context/AuthContext";
import DemoActivity from "@components/admin/activity/DemoActivity";
import { DEMO_STATUS } from "@components/admin/config/demoAccounts";
import { ACTIVITY_ACTION, ACTIVITY_SUBJECT, SIGN_IN_METHOD } from "@components/admin/config/demoActivity";
import { LocaleProvider } from "@i18n/LocaleContext";
import { expectNoAxeViolations } from "@src/test/a11y/axe";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const ACTIVITY = {
  account: {
    id: "d1",
    number: 1,
    status: DEMO_STATUS.active,
    label: "Tomorro",
    recipientName: "Faten A.",
    linkedinUrl: null,
    contactEmail: null,
    notes: null,
    lifetimeHours: 168,
    createdAt: "2026-12-18T09:00:00.000Z",
    firstUsedAt: "2026-12-19T10:42:00.000Z",
    deletesAt: "2026-12-26T10:42:00.000Z",
    deletedAt: null,
  },
  entries: [
    {
      id: "a",
      at: "2026-12-19T10:42:00.000Z",
      action: ACTIVITY_ACTION.firstSignIn,
      subject: ACTIVITY_SUBJECT.account,
      label: null,
      before: null,
      after: { method: SIGN_IN_METHOD.link },
    },
    {
      id: "b",
      at: "2026-12-19T10:51:00.000Z",
      action: ACTIVITY_ACTION.updated,
      subject: ACTIVITY_SUBJECT.spending,
      label: "Taxi gare de Lyon",
      before: { label: "Taxi gare de Lyon", amount: "18.00", category: "Transport" },
      after: { label: "Taxi gare de Lyon", amount: "21.50", category: "Transport" },
    },
    {
      id: "c",
      at: "2026-12-19T10:55:00.000Z",
      action: ACTIVITY_ACTION.imageUploaded,
      subject: ACTIVITY_SUBJECT.receipt,
      label: null,
      before: null,
      after: { file: "ticket.jpg" },
    },
  ],
  images: [{ file: "ticket.jpg", at: "2026-12-19T10:55:00.000Z", label: null }],
};

const ADMIN = {
  id: "u1",
  name: "Owner",
  email: "owner@example.com",
  baseCurrency: "EUR",
  language: "en",
  role: ROLE.admin,
  isDemo: false,
};

const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } });

/** PFA-339 — the activity screen: each change before → after, and the images sent. */
describe("demo activity screen", () => {
  afterEach(() => {
    vi.stubGlobal("fetch", () => new Promise<Response>(() => {}));
  });

  it("shows the timeline with before → after and the gallery", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.endsWith("/admin/demo-accounts/d1/activity")) return json(ACTIVITY);
        if (url.includes("/images/")) return json({ data: "data:image/png;base64,iVBORw0KGgo=" });
        return new Promise<Response>(() => {});
      }),
    );
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <LocaleProvider>
          <AuthProvider initialUser={ADMIN}>
            <DemoActivity accountId="d1" />
          </AuthProvider>
        </LocaleProvider>
      </QueryClientProvider>,
    );

    expect(await screen.findByRole("heading", { level: 1, name: "Tomorro" })).toBeTruthy();
    expect(screen.getByText("First sign-in")).toBeTruthy();
    expect(screen.getByText("One-click link")).toBeTruthy();
    expect(screen.getByText("Spending edited")).toBeTruthy();
    expect(screen.getByText(/18\.00/).tagName).toBe("S");
    expect(screen.getByText(/21\.50/)).toBeTruthy();
    expect(await screen.findByRole("button", { name: "Open ticket.jpg full size" })).toBeTruthy();
    await expectNoAxeViolations();
  });
});
