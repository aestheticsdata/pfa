import { MAILBOX_LANGUAGE } from "@contexts/identity/domain/demo-mailbox";
import type { MailboxLanguage, WelcomeFacts } from "@contexts/identity/domain/interfaces/demoMailboxTypes";

const HOURS_PER_DAY = 24;

interface Words {
  subject: string;
  hello: string;
  app: string;
  open: string;
  /** Between a label and its value: French puts a space before the colon. */
  colon: string;
  end: (duration: string) => string;
  mailbox: string;
  and: string;
  days: (count: number) => string;
  hours: (count: number) => string;
}

const WORDS: Record<MailboxLanguage, Words> = {
  [MAILBOX_LANGUAGE.fr]: {
    subject: "Accès à la démo de PFA",
    hello: "Bonjour,",
    app: "PFA est une application de suivi des dépenses personnelles : budget du mois, dépenses, charges récurrentes et statistiques.",
    open: "Ouvrir la démo",
    colon: " : ",
    end: (duration) =>
      `Ce compte est une démonstration, prérempli avec des données d'exemple. Il est supprimé, avec tout son contenu, ${duration} après la première visite.`,
    mailbox: "Cette boîte mail accompagne la démo et disparaît avec elle.",
    and: "et",
    days: (count) => `${count} jour${count > 1 ? "s" : ""}`,
    hours: (count) => `${count} heure${count > 1 ? "s" : ""}`,
  },
  [MAILBOX_LANGUAGE.en]: {
    subject: "Your access to the PFA demo",
    hello: "Hello,",
    app: "PFA is a personal expense tracker: monthly budget, spendings, recurring charges and statistics.",
    open: "Open the demo",
    colon: ": ",
    end: (duration) =>
      `This account is a demonstration, pre-filled with sample data. It is deleted, with everything in it, ${duration} after the first visit.`,
    mailbox: "This mailbox comes with the demo and goes away with it.",
    and: "and",
    days: (count) => `${count} day${count > 1 ? "s" : ""}`,
    hours: (count) => `${count} hour${count > 1 ? "s" : ""}`,
  },
};

const ENTITIES: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

const escaped = (value: string): string => value.replace(/[&<>"']/g, (character) => ENTITIES[character] ?? character);

function durationOf(lifetimeHours: number, { days, hours, and }: Words): string {
  const wholeDays = Math.floor(lifetimeHours / HOURS_PER_DAY);
  const rest = lifetimeHours % HOURS_PER_DAY;
  return [wholeDays > 0 && days(wholeDays), rest > 0 && hours(rest)].filter(Boolean).join(` ${and} `);
}

/**
 * The one email PFA sends to a demo account's mailbox (PFA-351): what the app is, the link, and how
 * long the account lasts. Never a date, which an edit would move, and never a password.
 */
export function writeWelcomeEmail({ url, lifetimeHours, language }: WelcomeFacts) {
  const words = WORDS[language];
  const end = words.end(durationOf(lifetimeHours, words));
  const paragraph = (content: string) => `<p>${content}</p>`;
  const body = [
    paragraph(escaped(words.hello)),
    paragraph(escaped(words.app)),
    paragraph(`<a href="${escaped(url)}">${escaped(words.open)}</a>`),
    paragraph(escaped(end)),
    paragraph(escaped(words.mailbox)),
  ].join("\n");
  return {
    subject: words.subject,
    text: [words.hello, words.app, `${words.open}${words.colon}${url}`, end, words.mailbox].join("\n\n"),
    html: `<!DOCTYPE html>\n<html lang="${language}">\n<body>\n${body}\n</body>\n</html>\n`,
  };
}
