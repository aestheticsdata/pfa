import type { MAILBOX_KEPT, MAILBOX_LANGUAGE } from "@contexts/identity/domain/demo-mailbox";

export type MailboxKept = (typeof MAILBOX_KEPT)[keyof typeof MAILBOX_KEPT];
export type MailboxLanguage = (typeof MAILBOX_LANGUAGE)[keyof typeof MAILBOX_LANGUAGE];

/** What the demo account's row keeps of its mailbox (PFA-351). Once the account is deleted, only the id is left. */
export interface KeptMailbox {
  id: string;
  address: string | null;
  login: string | null;
  linkCipher: string | null;
  passwordCipher: string | null;
  /** The end the mailbox host was last told. */
  endsAt: Date | null;
}

/** What the mailbox host is asked for. Asking again with the same `externalId` moves the end. */
export interface MailboxRequest {
  externalId: string;
  /** For the owner, in the host's own administration. */
  label: string;
  language: MailboxLanguage;
  endsAt: Date;
}

/** A mailbox as its host gives it, its secrets in clear. */
export interface OpenedMailbox {
  id: string;
  address: string;
  login: string;
  url: string;
  password: string;
}

/** What the admin copies: the login is the address. */
export interface DemoMailboxView {
  address: string;
  url: string;
  password: string;
}

/** What the welcome email is made from. */
export interface WelcomeRequest {
  demoAccountId: string;
  to: string;
  /** The demo link's path: the mailer puts the site's origin in front. */
  path: string;
  lifetimeHours: number;
  language: MailboxLanguage;
}

/** What the welcome email says. */
export interface WelcomeFacts {
  url: string;
  lifetimeHours: number;
  language: MailboxLanguage;
}
