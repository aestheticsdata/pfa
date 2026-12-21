import { ROLE } from "@auth/config/roles";
import { AuthProvider } from "@auth/context/AuthContext";
import { DEMO_STATUS } from "@components/admin/config/demoAccounts";
import DemoCredentialsSection from "@components/admin/dialogs/DemoCredentialsSection";
import DemoAccessLine from "@components/admin/list/DemoAccessLine";
import DemoAccountActions from "@components/admin/list/DemoAccountActions";
import DemoAccountCard from "@components/admin/list/DemoAccountCard";
import DemoAccountsList from "@components/admin/list/DemoAccountsList";
import DemoStatusBadge from "@components/admin/list/DemoStatusBadge";
import { LocaleProvider } from "@i18n/LocaleContext";
import { expectNoAxeViolations } from "@src/test/a11y/axe";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import frAdmin from "@text/fr/admin";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { AuthUser } from "@auth/interfaces/authTypes";
import type { DemoAccount } from "@src/schemas/demoAccounts";
import type { ReactNode } from "react";

const admin: AuthUser = {
  id: "u1",
  name: "Owner",
  email: "owner@example.com",
  baseCurrency: "EUR",
  language: "en",
  role: ROLE.admin,
  isDemo: false,
};

const account = (patch: Partial<DemoAccount> = {}): DemoAccount => ({
  id: "demo-1",
  number: 1,
  status: DEMO_STATUS.pending,
  label: "Acme",
  recipientName: null,
  linkedinUrl: null,
  contactEmail: null,
  notes: null,
  lifetimeHours: 168,
  createdAt: "2026-12-20T10:00:00.000Z",
  firstUsedAt: null,
  deletesAt: null,
  deletedAt: null,
  login: "demo-1-abcd@pfa-demo.test",
  hasPassword: true,
  linkPath: "/demo/tok",
  password: "old-pass",
  ...patch,
});

const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } });

const wrap = (node: ReactNode) => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <LocaleProvider>
        <AuthProvider initialUser={admin}>{node}</AuthProvider>
      </LocaleProvider>
    </QueryClientProvider>,
  );
};

/** PFA-343 — the credentials of a live demo account can be copied again from the admin. */
describe("demo credentials", () => {
  const writeText = vi.fn(async () => {});

  beforeEach(() => {
    Object.assign(navigator, { clipboard: { writeText } });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.endsWith("/credentials")) return json({ login: "demo-1-abcd@pfa-demo.test", password: "old-pass" });
        if (url.endsWith("/password")) return json({ login: "demo-1-abcd@pfa-demo.test", password: "new-pass" });
        if (url.endsWith("/link")) return json({ path: "/demo/tok" });
        return json([]);
      }),
    );
  });
  afterEach(() => {
    writeText.mockClear();
    vi.stubGlobal("fetch", () => new Promise<Response>(() => {}));
  });

  it("the desktop access line shows the link, login and password in full, each with a labelled copy", async () => {
    wrap(<DemoAccessLine account={account()} />);
    expect((screen.getByLabelText("Link") as HTMLInputElement).value).toMatch(/\/demo\/tok$/);
    expect(screen.getByDisplayValue("demo-1-abcd@pfa-demo.test")).toBeTruthy();
    expect(screen.getByDisplayValue("old-pass")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /^copy$/i })).toHaveLength(3);
    fireEvent.click(screen.getByRole("button", { name: /full message/i }));
    await waitFor(() => expect(writeText).toHaveBeenLastCalledWith(expect.stringContaining("old-pass")));
    expect(writeText).toHaveBeenLastCalledWith(expect.stringContaining("/demo/tok"));
  });

  it("the phone card copies the password from its icon; the desktop row has no such icon", async () => {
    const { unmount } = wrap(
      <DemoAccountActions
        account={account()}
        name="Acme"
        onEdit={() => {}}
      />,
    );
    expect(screen.queryByTitle(/password — Acme/i)).toBeNull();
    unmount();
    wrap(
      <DemoAccountActions
        account={account()}
        name="Acme"
        onEdit={() => {}}
        withCopyIcons
      />,
    );
    fireEvent.click(screen.getByTitle(/password — Acme/i));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("old-pass"));
  });

  it("offers no credentials once the account is deleted", () => {
    wrap(
      <DemoAccountActions
        account={account({ status: DEMO_STATUS.deleted, login: null, linkPath: null, password: null })}
        name="Acme"
        onEdit={() => {}}
        withCopyIcons
      />,
    );
    expect(screen.queryByTitle(/password — Acme/i)).toBeNull();
    expect(screen.queryByTitle(/link — Acme/i)).toBeNull();
  });

  it("an older account with no kept password gets a new one, shown to copy", async () => {
    wrap(<DemoCredentialsSection account={account({ hasPassword: false, password: null })} />);
    expect(screen.getByDisplayValue("demo-1-abcd@pfa-demo.test")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /new password/i }));
    expect(await screen.findByDisplayValue("new-pass")).toBeTruthy();
  });

  it("the credentials section has no axe violations", async () => {
    wrap(<DemoCredentialsSection account={account()} />);
    await expectNoAxeViolations();
  });

  it("the list groups live and ended accounts, one access panel open, ended folding away (PFA-347)", async () => {
    window.localStorage.clear();
    wrap(
      <DemoAccountsList
        accounts={[
          account({ id: "p", label: "Pending Co", status: DEMO_STATUS.pending }),
          account({
            id: "a",
            label: "Active Co",
            status: DEMO_STATUS.active,
            firstUsedAt: "2026-12-20T11:00:00.000Z",
            deletesAt: "2026-12-27T11:00:00.000Z",
          }),
          account({ id: "d", label: "Gone Co", status: DEMO_STATUS.deleted, deletedAt: "2026-12-21T09:00:00.000Z" }),
        ]}
        now={new Date("2026-12-21T10:00:00Z")}
        onEdit={() => {}}
      />,
    );
    const live = screen.getByRole("region", { name: "In progress" });
    const cards = within(live).getAllByRole("article");
    expect(cards.map((card) => card.getAttribute("aria-label"))).toEqual(["Active Co", "Pending Co"]);
    // The newest live account starts open; opening another closes it.
    expect(within(cards[0]).getByLabelText("Link")).toBeTruthy();
    fireEvent.click(within(cards[1]).getByRole("button", { name: "Pending Co" }));
    expect(within(cards[0]).queryByLabelText("Link")).toBeNull();
    expect(within(cards[1]).getByLabelText("Link")).toBeTruthy();

    const ended = screen.getByRole("region", { name: "Ended" });
    expect(within(ended).queryByTitle(/delete/i)).toBeNull();
    fireEvent.click(within(ended).getByRole("button", { name: "Hide" }));
    expect(within(ended).queryByRole("article")).toBeNull();
    expect(window.localStorage.getItem("pfa:admin-demo-ended-collapsed")).toBe("1");
    await expectNoAxeViolations();
  });

  it("the phone card: an Activity button for every account, delete only while live (PFA-347)", async () => {
    const now = new Date("2026-12-21T10:00:00Z");
    const { unmount } = wrap(
      <DemoAccountCard
        account={account({
          status: DEMO_STATUS.active,
          firstUsedAt: "2026-12-20T11:00:00.000Z",
          deletesAt: "2026-12-27T11:00:00.000Z",
        })}
        name="Acme"
        onEdit={() => {}}
        now={now}
      />,
    );
    expect(screen.getByRole("link", { name: "Activity" })).toBeTruthy();
    expect(screen.getByText(/^Active since/)).toBeTruthy();
    expect(screen.getByTitle(/delete this account — Acme/i)).toBeTruthy();
    await expectNoAxeViolations();
    unmount();

    wrap(
      <DemoAccountCard
        account={account({ status: DEMO_STATUS.expired, deletesAt: "2026-12-11T11:00:00.000Z" })}
        name="Acme"
        onEdit={() => {}}
        now={now}
      />,
    );
    expect(screen.getByText(/^Deleted automatically/)).toBeTruthy();
    expect(screen.queryByTitle(/delete this account/i)).toBeNull();
  });

  it("the deletion warning names the receipts it erases (PFA-347)", () => {
    expect(frAdmin.deletion.body(0)).toContain("revenus sont effacés");
    expect(frAdmin.deletion.body(1)).toContain("et le ticket envoyé");
    expect(frAdmin.deletion.body(2)).toContain("et les 2 tickets envoyés");
  });

  it("a deleted account's badge is neutral, never red (PFA-347)", () => {
    wrap(<DemoStatusBadge status={DEMO_STATUS.deleted} />);
    expect(screen.getByText(/deleted/i).className).not.toContain("text-neg");
  });
});
