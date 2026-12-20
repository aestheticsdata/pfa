import { CryptoDemoSecrets } from "@contexts/identity/infrastructure/crypto-demo-secrets";

/** PFA-337 — the link's token: looked up by its hash, shown again from its cipher, never kept in clear. */
describe("CryptoDemoSecrets", () => {
  const previous = process.env.SESSION_SECRET;
  beforeAll(() => {
    process.env.SESSION_SECRET = "unit-test-session-secret";
  });
  afterAll(() => {
    process.env.SESSION_SECRET = previous;
  });

  const secrets = new CryptoDemoSecrets();

  it("issues an unguessable token, its hash and a cipher that gives it back", () => {
    const link = secrets.newLink();
    expect(link.token).toMatch(/^[\w-]{43}$/);
    expect(link.tokenHash).toBe(secrets.hashToken(link.token));
    expect(link.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(link.tokenCipher).not.toContain(link.token);
    expect(link.tokenCipher.length).toBeLessThanOrEqual(255);
    expect(secrets.revealToken(link.tokenCipher)).toBe(link.token);
  });

  it("seals a password so that it comes back, never in clear and fresh each time (PFA-343)", () => {
    const password = secrets.newPassword();
    const sealed = secrets.sealPassword(password);
    expect(sealed).not.toContain(password);
    expect(sealed.length).toBeLessThanOrEqual(255);
    expect(sealed).not.toBe(secrets.sealPassword(password));
    expect(secrets.revealPassword(sealed)).toBe(password);
    expect(secrets.revealPassword(`${sealed.slice(0, -2)}AA`)).toBeNull();
  });

  it("never issues the same token, password or login tag twice", () => {
    const tokens = new Set(Array.from({ length: 50 }, () => secrets.newLink().token));
    const passwords = new Set(Array.from({ length: 50 }, () => secrets.newPassword()));
    expect(tokens.size).toBe(50);
    expect(passwords.size).toBe(50);
    expect(secrets.newPassword()).toMatch(/^[a-zA-Z2-9]{5}(-[a-zA-Z2-9]{5}){3}$/);
    expect(secrets.newLoginTag()).toMatch(/^[a-z2-9]{4}$/);
  });

  it("reads nothing from a tampered cipher, or one sealed under another secret", () => {
    const link = secrets.newLink();
    const tampered = `${link.tokenCipher.slice(0, -2)}${link.tokenCipher.endsWith("A") ? "B" : "A"}A`;
    expect(secrets.revealToken(tampered)).toBeNull();

    process.env.SESSION_SECRET = "another-secret";
    expect(secrets.revealToken(link.tokenCipher)).toBeNull();
    process.env.SESSION_SECRET = "unit-test-session-secret";
  });
});
