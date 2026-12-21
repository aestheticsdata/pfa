import { DEMO_STATUS } from "@components/admin/config/demoAccounts";
import {
  demoDisplayName,
  demoLinkUrl,
  formatHours,
  formatTimeLeft,
  fromHours,
  groupDemoAccounts,
  isEnded,
  isValidLifetime,
  presetOf,
  quotaTotal,
  remainingPercent,
  toDemoFields,
  toFormValues,
  toHours,
} from "@components/admin/helpers/demoAccountDisplay";
import { DEMO_QUOTA_ITEM } from "@components/demo/config/demoQuota";
import admin from "@text/fr/admin";
import { describe, expect, it } from "vitest";

import type { DemoAccount } from "@src/schemas/demoAccounts";

const account = (fields: Partial<DemoAccount> = {}): DemoAccount => ({
  id: "d1",
  number: 3,
  status: "pending",
  label: null,
  recipientName: null,
  linkedinUrl: null,
  contactEmail: null,
  notes: null,
  lifetimeHours: 168,
  createdAt: "2026-12-20T10:00:00.000Z",
  firstUsedAt: null,
  deletesAt: null,
  deletedAt: null,
  ...fields,
});

/** PFA-337 — what the admin list shows of a demo account. */
describe("demoAccountDisplay", () => {
  it("groups live accounts (active first) apart from ended ones, keeping their order", () => {
    const accounts = [
      account({ id: "p1", status: DEMO_STATUS.pending }),
      account({ id: "a1", status: DEMO_STATUS.active }),
      account({ id: "d1", status: DEMO_STATUS.deleted }),
      account({ id: "a2", status: DEMO_STATUS.active }),
      account({ id: "e1", status: DEMO_STATUS.expired }),
    ];
    const { live, ended } = groupDemoAccounts(accounts);
    expect(live.map((item) => item.id)).toEqual(["a1", "a2", "p1"]);
    expect(ended.map((item) => item.id)).toEqual(["d1", "e1"]);
    expect(isEnded(account({ status: DEMO_STATUS.expired }))).toBe(true);
    expect(isEnded(account({ status: DEMO_STATUS.active }))).toBe(false);
  });

  it("sums a quota group, full once one of its limits is reached", () => {
    expect(quotaTotal([])).toEqual({ used: 0, max: 0, full: false });
    expect(
      quotaTotal([
        { item: DEMO_QUOTA_ITEM.spending, used: 4, max: 4 },
        { item: DEMO_QUOTA_ITEM.recurring, used: 1, max: 4 },
      ]),
    ).toEqual({ used: 5, max: 8, full: true });
  });

  it("falls back to a generated name when nothing identifies the row", () => {
    expect(demoDisplayName(account(), admin.list.fallbackName)).toBe("Démo n° 3 — 20/12");
    expect(demoDisplayName(account({ recipientName: "Ada L." }), admin.list.fallbackName)).toBe("Ada L.");
    expect(demoDisplayName(account({ label: "Acme", recipientName: "Ada" }), admin.list.fallbackName)).toBe("Acme");
  });

  it("puts the link on the admin's own origin", () => {
    expect(demoLinkUrl("/demo/abc_-1", "https://pfa.example.com")).toBe("https://pfa.example.com/demo/abc_-1");
  });

  it("writes durations in days and hours", () => {
    expect(formatHours(134, admin.duration)).toBe("5 j 14 h");
    expect(formatHours(18, admin.duration)).toBe("18 h");
    expect(formatHours(168, admin.duration)).toBe("7 j");
    expect(formatHours(0.5, admin.duration)).toBe("< 1 h");
    const now = new Date("2026-12-20T10:00:00Z");
    expect(formatTimeLeft(new Date("2026-12-21T04:30:00Z"), now, admin.duration)).toBe("18 h");
    expect(formatTimeLeft(new Date("2026-12-19T00:00:00Z"), now, admin.duration)).toBe("< 1 h");
  });

  it("measures the lifetime left", () => {
    const now = new Date("2026-12-20T10:00:00Z");
    expect(remainingPercent(account(), now)).toBe(100);
    expect(remainingPercent(account({ lifetimeHours: 10, deletesAt: "2026-12-20T15:00:00Z" }), now)).toBe(50);
    expect(remainingPercent(account({ lifetimeHours: 10, deletesAt: "2026-12-19T15:00:00Z" }), now)).toBe(0);
  });

  it("matches quick choices and converts custom lifetimes", () => {
    expect(presetOf(168)).toBe("week");
    expect(presetOf(4320)).toBe("halfYear");
    expect(presetOf(5)).toBeNull();
    expect(toHours({ value: 3, unit: "days" })).toBe(72);
    expect(toHours({ value: 5, unit: "hours" })).toBe(5);
    expect(fromHours(72)).toEqual({ value: 3, unit: "days" });
    expect(fromHours(30)).toEqual({ value: 30, unit: "hours" });
  });

  it("accepts 1 hour to 6 months, in whole hours", () => {
    expect([1, 168, 4320].every(isValidLifetime)).toBe(true);
    expect([0, 4321, 2.5, Number.NaN].some(isValidLifetime)).toBe(false);
  });

  it("sends blank fields as not filled in, and reads an account back into the form", () => {
    expect(
      toDemoFields({
        label: " Acme ",
        recipientName: "",
        linkedinUrl: "  ",
        contactEmail: "",
        notes: "",
        lifetimeHours: 24,
      }),
    ).toEqual({
      label: "Acme",
      recipientName: null,
      linkedinUrl: null,
      contactEmail: null,
      notes: null,
      lifetimeHours: 24,
    });
    expect(toFormValues(null)).toMatchObject({ label: "", lifetimeHours: 168 });
    expect(toFormValues(account({ notes: "x", lifetimeHours: 5 }))).toMatchObject({ notes: "x", lifetimeHours: 5 });
  });
});
