import { MAILBOX_LANGUAGE } from "@contexts/identity/domain/demo-mailbox";
import { writeWelcomeEmail } from "@contexts/identity/domain/welcome-email";

const url = "https://pfa.test/demo/tok";

/** PFA-351 — the email that waits in a demo account's mailbox. */
describe("writeWelcomeEmail", () => {
  it("says in French what the app is, the link, that it is a demonstration and how long it lasts", () => {
    const { subject, text, html } = writeWelcomeEmail({ url, lifetimeHours: 168, language: MAILBOX_LANGUAGE.fr });
    expect(subject).toBe("Accès à la démo de PFA");
    expect(text).toContain("suivi des dépenses personnelles");
    expect(text).toContain(`Ouvrir la démo : ${url}`);
    expect(text).toContain("une démonstration");
    expect(text).toContain("7 jours après la première visite");
    expect(html).toContain(`<a href="${url}">Ouvrir la démo</a>`);
    expect(html).toContain('<html lang="fr">');
  });

  it("says the same in English", () => {
    const { subject, text } = writeWelcomeEmail({ url, lifetimeHours: 1, language: MAILBOX_LANGUAGE.en });
    expect(subject).toBe("Your access to the PFA demo");
    expect(text).toContain(`Open the demo: ${url}`);
    expect(text).toContain("1 hour after the first visit");
  });

  it.each([
    [24, "1 day after"],
    [30, "1 day and 6 hours after"],
    [4320, "180 days after"],
  ])("writes %p hours as %p", (lifetimeHours, words) => {
    expect(writeWelcomeEmail({ url, lifetimeHours, language: MAILBOX_LANGUAGE.en }).text).toContain(words);
  });

  it("escapes what goes in the page", () => {
    const { html } = writeWelcomeEmail({
      url: `https://pfa.test/demo/"><script>'&`,
      lifetimeHours: 24,
      language: MAILBOX_LANGUAGE.fr,
    });
    expect(html).toContain('href="https://pfa.test/demo/&quot;&gt;&lt;script&gt;&#39;&amp;"');
    expect(html).not.toContain("<script>");
    expect(html).toContain("d&#39;exemple");
  });
});
