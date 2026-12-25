import { ROLE } from "@auth/config/roles";
import { AuthProvider } from "@auth/context/AuthContext";
import { DEMO_STATUS } from "@components/admin/config/demoAccounts";
import DemoCredentialsSection from "@components/admin/dialogs/DemoCredentialsSection";
import DemoLinkResult from "@components/admin/dialogs/DemoLinkResult";
import DemoAccessLine from "@components/admin/list/DemoAccessLine";
import { LocaleProvider } from "@i18n/LocaleContext";
import { expectNoAxeViolations } from "@src/test/a11y/axe";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import enAdmin from "@text/en/admin";
import frAdmin from "@text/fr/admin";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { AuthUser } from "@auth/interfaces/authTypes";
import type { DemoAccount, DemoMailbox } from "@src/schemas/demoAccounts";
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

const mailbox: DemoMailbox = {
  address: "demo.k3x@mail.test",
  url: "https://mail.test/demo#tok",
  password: "mail-pass",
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

const result = (given?: DemoMailbox | null) => (
  <DemoLinkResult
    generated={{ account: account(), path: "/demo/tok", login: "demo-1", password: "pass", mailbox: given }}
    name="Acme"
    onDone={() => {}}
  />
);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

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

const screens = [
  ["after the creation", (given?: DemoMailbox | null) => result(given)],
  ["in the list", (given?: DemoMailbox | null) => <DemoAccessLine account={account({ mailbox: given })} />],
  [
    "in the edit dialog",
    (given?: DemoMailbox | null) => <DemoCredentialsSection account={account({ mailbox: given })} />,
  ],
] as const;

/** PFA-351 — the demo account's mailbox, wherever the account's own access is shown. */
describe("demo mailbox", () => {
  const writeText = vi.fn(async (_text: string) => {});
  let answer: () => Promise<Response>;

  beforeEach(() => {
    Object.assign(navigator, { clipboard: { writeText } });
    answer = async () => json(mailbox);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => (url.endsWith("/admin/demo-accounts/demo-1/mailbox") ? answer() : json([]))),
    );
  });
  afterEach(() => {
    writeText.mockClear();
    vi.stubGlobal("fetch", () => new Promise<Response>(() => {}));
  });

  describe.each(screens)("%s", (_name, show) => {
    it("shows its link, address and password, and puts them in the whole message", async () => {
      wrap(show(mailbox));
      for (const value of Object.values(mailbox)) expect(screen.getByDisplayValue(value)).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Get a mailbox" })).toBeNull();

      fireEvent.click(screen.getByRole("button", { name: /full message/i }));
      await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
      for (const value of Object.values(mailbox)) expect(writeText.mock.calls[0][0]).toContain(value);
      await expectNoAxeViolations();
    });

    it("without one, says so and gets it from the button", async () => {
      wrap(show(null));
      expect(screen.getByText("No mailbox yet for this account.")).toBeTruthy();
      await expectNoAxeViolations();

      fireEvent.click(screen.getByRole("button", { name: "Get a mailbox" }));
      expect(await screen.findByDisplayValue(mailbox.address)).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: /full message/i }));
      await waitFor(() => expect(writeText).toHaveBeenCalledWith(expect.stringContaining(mailbox.url)));
    });

    it("says nothing of a mailbox when the API has no mail settings", async () => {
      wrap(show());
      expect(screen.queryByText(/mailbox/i)).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: /full message/i }));
      await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
      expect(writeText.mock.calls[0][0]).not.toMatch(/mailbox/i);
    });
  });

  it("waits with a disabled button, then says that it failed and lets ask again", async () => {
    let refuse = (_response: Response) => {};
    answer = () =>
      new Promise((resolve) => {
        refuse = resolve;
      });
    wrap(result(null));
    fireEvent.click(screen.getByRole("button", { name: "Get a mailbox" }));
    const waiting = await screen.findByRole("button", { name: "Asking for it…" });
    expect((waiting as HTMLButtonElement).disabled).toBe(true);

    await waitFor(() => expect(fetch).toHaveBeenCalled());
    refuse(json({ code: "DEMO_MAILBOX_UNAVAILABLE" }, 409));
    expect((await screen.findByRole("alert")).textContent).toBe(enAdmin.mailbox.failed);
    expect((screen.getByRole("button", { name: "Get a mailbox" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("the message names the mailbox in both languages, and only when there is one", () => {
    const share = { url: "u", login: "l", password: "p", duration: "7 j" };
    for (const text of [frAdmin, enAdmin]) {
      expect(text.result.message({ ...share, mailbox })).toContain(mailbox.address);
      expect(text.result.message({ ...share, mailbox: null })).not.toMatch(/boîte|mailbox/i);
    }
  });
});
