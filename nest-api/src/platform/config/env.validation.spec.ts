import { validate } from "@config/env.validation";

/** The start-up check (PFA-264): a missing or malformed variable stops the boot, by name. */
describe("validate (environment)", () => {
  const base = {
    PORT: "6100",
    DATABASE_URL: "mysql://user:secret@localhost:3306/pfa",
    SESSION_SECRET: "a-session-secret-long-enough",
  };
  const production = {
    ...base,
    NODE_ENV: "production",
    PFA_INVOICES_IMAGES_PATH: "/srv/invoices",
    PFA_BACKUP_SERVER_IP: "192.0.2.10",
    DEBIAN_OVH_VPS_SSH_USER: "backup",
    DEBIAN_OVH_VPS_SSH_KEY_PATH: "/srv/key",
    PFA_BACKUP_INVOICES_SERVER_PATH: "/srv/remote-invoices",
  };

  it("accepts a development environment without the production-only variables", () => {
    expect(validate(base)).toEqual(base);
  });

  it("accepts a complete production environment", () => {
    expect(validate(production)).toEqual(production);
  });

  it("names a missing required variable", () => {
    const { SESSION_SECRET: _omitted, ...withoutSecret } = base;
    expect(() => validate(withoutSecret)).toThrow(/SESSION_SECRET/);
  });

  it("names a production-only variable missing in production", () => {
    const { PFA_BACKUP_SERVER_IP: _omitted, ...withoutBackupHost } = production;
    expect(() => validate(withoutBackupHost)).toThrow(/PFA_BACKUP_SERVER_IP/);
  });

  it("refuses a malformed value", () => {
    expect(() => validate({ ...base, COOKIE_SECURE: "yes" })).toThrow(/COOKIE_SECURE/);
    expect(() => validate({ ...base, DATABASE_URL: "localhost:3306" })).toThrow(/DATABASE_URL/);
  });

  describe("mail app (PFA-351)", () => {
    const mail = {
      POSTWELL_URL: "https://mail.test",
      POSTWELL_API_KEY: "key",
      POSTWELL_SMTP_HOST: "192.0.2.20",
      POSTWELL_SMTP_PORT: "2525",
      POSTWELL_SMTP_LOGIN: "pfa",
      POSTWELL_SMTP_PASSWORD: "smtp-secret",
      MAIL_FROM: "demo@pfa.test",
    };
    const none = Object.fromEntries(Object.keys(mail).map((name) => [name, ""]));

    it("accepts all the settings, or none, or all empty", () => {
      for (const settings of [mail, {}, none]) expect(() => validate({ ...base, ...settings })).not.toThrow();
    });

    it.each(Object.keys(mail))("names %s when it alone is missing or empty", (name) => {
      for (const value of [undefined, ""]) {
        expect(() => validate({ ...base, ...mail, [name]: value })).toThrow(new RegExp(`${name}: .*all together`));
      }
    });

    it("refuses a malformed one, without repeating any value", () => {
      const wrong = { ...mail, POSTWELL_URL: "mail.test", POSTWELL_SMTP_PORT: "70000" };
      expect(() => validate({ ...base, ...wrong })).toThrow(/POSTWELL_URL[\s\S]*POSTWELL_SMTP_PORT/);
      expect(() => validate({ ...base, ...wrong })).not.toThrow(/smtp-secret/);
    });
  });

  describe("Keepsake (PFA-358)", () => {
    const keepsake = { KEEPSAKE_URL: "https://keepsake.test", KEEPSAKE_KEY: "keepsake_secret" };

    it("accepts both settings, or none, or both empty", () => {
      for (const settings of [keepsake, {}, { KEEPSAKE_URL: "", KEEPSAKE_KEY: "" }]) {
        expect(() => validate({ ...base, ...settings })).not.toThrow();
      }
    });

    it.each(Object.keys(keepsake))("names %s when it alone is missing, and never repeats the key", (name) => {
      for (const value of [undefined, ""]) {
        const incomplete = { ...base, ...keepsake, [name]: value };
        expect(() => validate(incomplete)).toThrow(new RegExp(`${name}: .*together`));
        expect(() => validate(incomplete)).not.toThrow(/keepsake_secret/);
      }
    });
  });
});
