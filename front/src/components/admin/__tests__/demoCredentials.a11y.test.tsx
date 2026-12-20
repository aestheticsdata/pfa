import { ROLE } from "@auth/config/roles";
import { AuthProvider } from "@auth/context/AuthContext";
import { DEMO_STATUS } from "@components/admin/config/demoAccounts";
import DemoCredentialsSection from "@components/admin/dialogs/DemoCredentialsSection";
import DemoAccountActions from "@components/admin/list/DemoAccountActions";
import DemoStatusBadge from "@components/admin/list/DemoStatusBadge";
import { LocaleProvider } from "@i18n/LocaleContext";
import { expectNoAxeViolations } from "@src/test/a11y/axe";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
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

  it("the row copies the password and the whole message of a live account", async () => {
    wrap(
      <DemoAccountActions
        account={account()}
        name="Acme"
        onEdit={() => {}}
      />,
    );
    fireEvent.click(screen.getByTitle(/password — Acme/i));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("old-pass"));
    fireEvent.click(screen.getByTitle(/full message — Acme/i));
    await waitFor(() => expect(writeText).toHaveBeenLastCalledWith(expect.stringContaining("old-pass")));
    expect(writeText).toHaveBeenLastCalledWith(expect.stringContaining("/demo/tok"));
  });

  it("offers no credentials once the account is deleted", () => {
    wrap(
      <DemoAccountActions
        account={account({ status: DEMO_STATUS.deleted, login: null })}
        name="Acme"
        onEdit={() => {}}
      />,
    );
    expect(screen.queryByTitle(/password — Acme/i)).toBeNull();
    expect(screen.queryByTitle(/full message — Acme/i)).toBeNull();
  });

  it("an older account with no kept password gets a new one, shown to copy", async () => {
    wrap(
      <DemoCredentialsSection
        account={account({ hasPassword: false })}
        login="demo-1-abcd@pfa-demo.test"
      />,
    );
    expect(screen.getByDisplayValue("demo-1-abcd@pfa-demo.test")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /new password/i }));
    expect(await screen.findByDisplayValue("new-pass")).toBeTruthy();
  });

  it("the credentials section has no axe violations", async () => {
    wrap(
      <DemoCredentialsSection
        account={account()}
        login="demo-1-abcd@pfa-demo.test"
      />,
    );
    await expectNoAxeViolations();
  });

  it("a deleted account's badge is in the coral look", () => {
    wrap(<DemoStatusBadge status={DEMO_STATUS.deleted} />);
    expect(screen.getByText(/deleted/i).className).toContain("text-neg");
  });
});
