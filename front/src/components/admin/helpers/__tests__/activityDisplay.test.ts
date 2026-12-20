import { ACTIVITY_ACTION, ACTIVITY_SUBJECT, SIGN_IN_METHOD } from "@components/admin/config/demoActivity";
import {
  changesOf,
  countsOf,
  formatValue,
  groupByDay,
  signInMethodOf,
  summaryParts,
} from "@components/admin/helpers/activityDisplay";
import { describe, expect, it } from "vitest";

import type { ValueFormat } from "@components/admin/interfaces/demoActivityTypes";
import type { DemoActivityEntry } from "@src/schemas/demoActivity";

const fmt: ValueFormat = {
  locale: "fr",
  amount: (value) => `${value.toFixed(2)} €`,
  day: (iso) => `day ${iso}`,
  yes: "oui",
  no: "non",
};

const entry = (over: Partial<DemoActivityEntry>): DemoActivityEntry => ({
  id: "e",
  at: "2026-12-19T10:42:00",
  action: ACTIVITY_ACTION.created,
  subject: ACTIVITY_SUBJECT.spending,
  label: "Lunch",
  before: null,
  after: null,
  ...over,
});

describe("activity display (PFA-339)", () => {
  it("groups the log by day, keeping its order", () => {
    const days = groupByDay([
      entry({ id: "a", at: "2026-12-19T10:42:00" }),
      entry({ id: "b", at: "2026-12-19T11:02:00" }),
      entry({ id: "c", at: "2026-12-20T09:15:00" }),
    ]);
    expect(days.map((day) => [day.day, day.entries.map((e) => e.id)])).toEqual([
      ["2026-12-19", ["a", "b"]],
      ["2026-12-20", ["c"]],
    ]);
  });

  it("shows only the fields an edit moved, with before and after", () => {
    const changes = changesOf(
      entry({
        action: ACTIVITY_ACTION.updated,
        before: { label: "Taxi", amount: "18.00", category: "Transport" },
        after: { label: "Taxi", amount: "21.50", category: "Transport" },
      }),
      fmt,
    );
    expect(changes).toEqual([{ key: "amount", before: "18.00 €", after: "21.50 €" }]);
  });

  it("shows what a creation holds and what a deletion held, without the label", () => {
    expect(changesOf(entry({ after: { label: "Lunch", amount: "23.40", date: "2026-12-19" } }), fmt)).toEqual([
      { key: "amount", before: null, after: "23.40 €" },
      { key: "date", before: null, after: "day 2026-12-19" },
    ]);
    expect(
      changesOf(entry({ action: ACTIVITY_ACTION.deleted, before: { label: "Café", amount: "2.80" } }), fmt),
    ).toEqual([{ key: "amount", before: "2.80 €", after: null }]);
  });

  it("writes values by their kind", () => {
    expect(formatValue("income", "3200", fmt)).toBe("3200.00 €");
    expect(formatValue("month", "2026-12-01", fmt)).toBe("day 2026-12-01");
    expect(formatValue("x", true, fmt)).toBe("oui");
    expect(formatValue("x", null, fmt)).toBeNull();
    expect(formatValue("name", "Food", fmt)).toBe("Food");
  });

  it("reads a burst's summary back, skipping unknown keys", () => {
    expect(summaryParts({ "created.spending": 2, "imageUploaded.receipt": 1, "nope.spending": 4 })).toEqual([
      { action: ACTIVITY_ACTION.created, subject: ACTIVITY_SUBJECT.spending, count: 2 },
      { action: ACTIVITY_ACTION.imageUploaded, subject: ACTIVITY_SUBJECT.receipt, count: 1 },
    ]);
  });

  it("counts actions, sessions and changes", () => {
    const counts = countsOf([
      entry({ action: ACTIVITY_ACTION.firstSignIn, subject: ACTIVITY_SUBJECT.account }),
      entry({ action: ACTIVITY_ACTION.created }),
      entry({ action: ACTIVITY_ACTION.updated }),
      entry({ action: ACTIVITY_ACTION.deleted }),
      entry({ action: ACTIVITY_ACTION.signedIn, subject: ACTIVITY_SUBJECT.account }),
      entry({ action: ACTIVITY_ACTION.imageUploaded, subject: ACTIVITY_SUBJECT.receipt }),
    ]);
    expect(counts).toEqual({ actions: 4, sessions: 2, created: 1, updated: 1, deleted: 1 });
  });

  it("reads the sign-in method", () => {
    expect(signInMethodOf(entry({ after: { method: SIGN_IN_METHOD.link } }))).toBe(SIGN_IN_METHOD.link);
    expect(signInMethodOf(entry({ after: { method: "other" } }))).toBeNull();
  });
});
