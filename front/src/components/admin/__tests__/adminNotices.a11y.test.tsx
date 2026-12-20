import { ROLE } from "@auth/config/roles";
import { AuthProvider } from "@auth/context/AuthContext";
import NavBar from "@components/shared/navBar/NavBar";
import { LocaleProvider } from "@i18n/LocaleContext";
import { expectNoAxeViolations } from "@src/test/a11y/axe";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { AuthUser } from "@auth/interfaces/authTypes";

const user = (role: AuthUser["role"]): AuthUser => ({
  id: "u1",
  name: "Owner",
  email: "owner@example.com",
  baseCurrency: "EUR",
  language: "fr",
  role,
  isDemo: false,
});

/** Every request answers the unread count; anything else would be a request the badge should not make. */
const answerUnread = () => {
  const fetch = vi.fn(async (url: string) =>
    url.endsWith("/admin/notifications/unread")
      ? new Response(JSON.stringify({ count: 3, warning: true }), { headers: { "Content-Type": "application/json" } })
      : new Promise<Response>(() => {}),
  );
  vi.stubGlobal("fetch", fetch);
  return fetch;
};

const renderNav = (role: AuthUser["role"]) => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <NuqsTestingAdapter>
      <QueryClientProvider client={queryClient}>
        <LocaleProvider>
          <AuthProvider initialUser={user(role)}>
            <NavBar />
          </AuthProvider>
        </LocaleProvider>
      </QueryClientProvider>
    </NuqsTestingAdapter>,
  );
};

/** PFA-339 — the admin badge: on the Admin link, from any page, for the admin only. */
describe("admin notices badge", () => {
  afterEach(() => {
    vi.stubGlobal("fetch", () => new Promise<Response>(() => {}));
  });

  it("shows the unread count on the Admin link, in the to-review look", async () => {
    answerUnread();
    renderNav(ROLE.admin);

    const badges = await screen.findAllByTestId("admin-unread");
    // The desktop nav and the mobile drawer.
    expect(badges).toHaveLength(2);
    expect(badges[0].textContent).toContain("3");
    expect(badges[0].dataset.warning).toBe("true");
    await expectNoAxeViolations();
  });

  it("never asks for nor shows a count to any other account", async () => {
    const fetch = answerUnread();
    renderNav(ROLE.user);

    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByTestId("admin-unread")).toBeNull();
    expect(fetch.mock.calls.some(([url]) => String(url).includes("/admin/"))).toBe(false);
  });
});
