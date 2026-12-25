import { DEMO_LIFETIME_HOURS, DEMO_STATUS, DemoAccount } from "@contexts/identity/domain/demo-account";
import { InvalidDemoLifetime } from "@contexts/identity/domain/identity-errors";
import type { DemoAccountPatch } from "@contexts/identity/domain/interfaces/demoAccountTypes";

const CREATED = new Date("2026-12-20T10:00:00Z");
const HOUR = 60 * 60 * 1000;

const create = (fields: DemoAccountPatch = {}) =>
  DemoAccount.create({
    ...fields,
    id: "demo-1",
    number: 1,
    userId: "user-1",
    tokenHash: "hash",
    tokenCipher: "cipher",
    passwordCipher: "password-cipher",
    createdAt: CREATED,
    firstUsedAt: null,
    deletedAt: null,
    mailbox: null,
  });

/** PFA-337 — a demo account's lifetime, status and what each side may see of it. */
describe("DemoAccount", () => {
  describe("lifetime", () => {
    it("defaults to 168 hours when omitted", () => {
      expect(create().snapshot().lifetimeHours).toBe(168);
    });

    it("accepts 1 hour and 6 months", () => {
      expect(create({ lifetimeHours: 1 }).snapshot().lifetimeHours).toBe(1);
      expect(create({ lifetimeHours: DEMO_LIFETIME_HOURS.max }).snapshot().lifetimeHours).toBe(4320);
    });

    it.each([0, -5, DEMO_LIFETIME_HOURS.max + 1, 1.5])("refuses %p hours, at creation and on edit", (hours) => {
      expect(() => create({ lifetimeHours: hours })).toThrow(InvalidDemoLifetime);
      expect(() => create().update({ lifetimeHours: hours })).toThrow(InvalidDemoLifetime);
    });

    it("counts from the first sign-in, and an edit moves the deletion date", () => {
      const demo = create({ lifetimeHours: 24 });
      expect(demo.deletesAt()).toBeNull();

      const firstUse = new Date(CREATED.getTime() + 5 * HOUR);
      demo.recordSignIn(firstUse);
      expect(demo.deletesAt()).toEqual(new Date(firstUse.getTime() + 24 * HOUR));

      demo.update({ lifetimeHours: 72 });
      expect(demo.deletesAt()).toEqual(new Date(firstUse.getTime() + 72 * HOUR));
    });
  });

  describe("status", () => {
    it("is pending until used, and an unused link never expires", () => {
      expect(create().status(new Date("2030-01-01"))).toBe(DEMO_STATUS.pending);
      expect(create().isUsable(new Date("2030-01-01"))).toBe(true);
    });

    it("is active during its lifetime, then expired", () => {
      const demo = create({ lifetimeHours: 2 });
      demo.recordSignIn(CREATED);
      expect(demo.status(new Date(CREATED.getTime() + HOUR))).toBe(DEMO_STATUS.active);
      expect(demo.status(new Date(CREATED.getTime() + 2 * HOUR))).toBe(DEMO_STATUS.expired);
      expect(demo.isUsable(new Date(CREATED.getTime() + 2 * HOUR))).toBe(false);
    });

    it("is deleted once its account is gone", () => {
      const demo = DemoAccount.restore({ ...create().snapshot(), userId: null, deletedAt: CREATED });
      expect(demo.status(CREATED)).toBe(DEMO_STATUS.deleted);
      expect(demo.isUsable(CREATED)).toBe(false);
      expect(demo.view(CREATED).deletesAt).toBeNull();
    });
  });

  it("records the first sign-in only", () => {
    const demo = create();
    expect(demo.recordSignIn(CREATED)).toBe(true);
    expect(demo.recordSignIn(new Date(CREATED.getTime() + HOUR))).toBe(false);
    expect(demo.snapshot().firstUsedAt).toEqual(CREATED);
  });

  describe("recipient fields", () => {
    it("are all optional, and a blank one reads as not filled in", () => {
      const demo = create({ label: "  ", recipientName: "Ada L.", notes: "" });
      expect(demo.view(CREATED)).toMatchObject({
        label: null,
        recipientName: "Ada L.",
        linkedinUrl: null,
        contactEmail: null,
        notes: null,
      });
    });

    it("are editable one by one, and null clears one", () => {
      const demo = create({ label: "Acme", recipientName: "Ada" });
      demo.update({ recipientName: null, notes: "sent on LinkedIn" });
      expect(demo.view(CREATED)).toMatchObject({ label: "Acme", recipientName: null, notes: "sent on LinkedIn" });
    });
  });

  it("never shows its mailbox to the admin's view, nor to the account (PFA-351)", () => {
    const mailbox = { id: "m", address: "a@mail.test", login: "a", linkCipher: "l", passwordCipher: "p", endsAt: null };
    const demo = DemoAccount.restore({ ...create().snapshot(), mailbox });
    expect(demo.view(CREATED)).not.toHaveProperty("mailbox");
    expect(demo.selfView()).not.toHaveProperty("mailbox");
  });

  it("never shows the token's hash or cipher to the admin, nor anything of the recipient to the account", () => {
    const demo = create({ label: "Acme", contactEmail: "hr@acme.test" });
    expect(Object.keys(demo.view(CREATED))).not.toEqual(
      expect.arrayContaining(["tokenHash", "tokenCipher", "passwordCipher"]),
    );
    expect(demo.selfView()).toEqual({ lifetimeHours: 168, firstUsedAt: null, deletesAt: null });
  });
});
