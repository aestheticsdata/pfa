import type { DEMO_SIGN_IN, DEMO_STATUS } from "@contexts/identity/domain/demo-account";
import type { DemoMailboxView, KeptMailbox } from "@contexts/identity/domain/interfaces/demoMailboxTypes";
import type { DemoQuotaView } from "@contexts/identity/domain/interfaces/demoQuotaTypes";

export type DemoStatus = (typeof DEMO_STATUS)[keyof typeof DEMO_STATUS];
export type DemoSignIn = (typeof DEMO_SIGN_IN)[keyof typeof DEMO_SIGN_IN];

/**
 * Who a demo account was generated for (PFA-337). Private to the admin: never shown in the demo
 * account itself. Every field is optional; null means "not filled in".
 */
export interface DemoRecipient {
  label: string | null;
  recipientName: string | null;
  linkedinUrl: string | null;
  contactEmail: string | null;
  notes: string | null;
}

/** A demo account's row, as it is kept. The link's token is only ever a hash and a cipher here. */
export interface DemoAccountState extends DemoRecipient {
  id: string;
  /** Running number, for the fallback name of a row with no recipient info. */
  number: number;
  /** Null once the account and its data are deleted (PFA-340): the row stays for the list. */
  userId: string | null;
  tokenHash: string;
  tokenCipher: string;
  /** The password, sealed (PFA-343); null for an older account until a new one is issued. */
  passwordCipher: string | null;
  lifetimeHours: number;
  createdAt: Date;
  firstUsedAt: Date | null;
  deletedAt: Date | null;
  /** Its mailbox (PFA-351); null when it has none yet. */
  mailbox: KeptMailbox | null;
}

/** What the admin fills in at creation, or changes later: any recipient field, and the lifetime. All optional. */
export type DemoAccountPatch = Partial<DemoRecipient> & { lifetimeHours?: number };

/** A new demo account's row before its recipient fields are cleaned and its lifetime defaulted. */
export type NewDemoAccount = Omit<DemoAccountState, keyof DemoRecipient | "lifetimeHours"> & DemoAccountPatch;

/** The demo account as the admin list shows it. */
export interface DemoAccountView extends DemoRecipient {
  id: string;
  number: number;
  status: DemoStatus;
  lifetimeHours: number;
  createdAt: Date;
  firstUsedAt: Date | null;
  /** When the account will be deleted: null while the link was never used (or once deleted). */
  deletesAt: Date | null;
  deletedAt: Date | null;
}

/** A line of the admin's list: the account and what it used of its quotas (PFA-338), null once deleted. */
export interface DemoAccountListing extends DemoAccountView {
  quotas: DemoQuotaView | null;
  /** The account's login while it can still be used (PFA-343); null once expired or deleted. */
  login: string | null;
  /** Whether its password can be copied again, or has to be issued anew first (PFA-343). */
  hasPassword: boolean;
  /** The link's path while the account can be used (PFA-344), shown in full in the admin's row. */
  linkPath: string | null;
  /** The password while the account can be used and it was kept (PFA-344); null otherwise. */
  password: string | null;
  /** A notice about it is still unread (PFA-348): the dot before its name. */
  unread: boolean;
  /** Its mailbox while the account can be used (PFA-351), null without one; absent when the app has no mail settings. */
  mailbox?: DemoMailboxView | null;
}

/** What the admin's row shows of a live demo account (PFA-344): its link, login and password. */
export interface DemoAccess {
  login: string;
  linkPath: string | null;
  password: string | null;
  mailbox?: DemoMailboxView | null;
}

/** A demo account's login and password, for the admin to copy again (PFA-343). */
export interface DemoCredentials {
  login: string;
  password: string;
}

/** A new password for a demo account, and what is kept of it. */
export interface DemoPasswordSecret {
  passwordHash: string;
  passwordCipher: string;
}

/** A link's token, as the visitor holds it, and what is kept of it. */
export interface DemoLinkSecret {
  token: string;
  tokenHash: string;
  tokenCipher: string;
}

/** A freshly generated demo account: the only answer that ever carries the plain password. */
export interface GeneratedDemoAccount {
  account: DemoAccountView;
  token: string;
  login: string;
  password: string;
  /** Null when it could not be made yet; absent when the app has no mail settings (PFA-351). */
  mailbox?: DemoMailboxView | null;
}

/** What the demo account itself may know of its own lifetime (the banner): nothing about the recipient. */
export interface DemoSelfView {
  lifetimeHours: number;
  firstUsedAt: Date | null;
  deletesAt: Date | null;
}

/** The banner's dates and the quota card (PFA-338), in one answer. */
export interface DemoSelfStatus extends DemoSelfView {
  quotas: DemoQuotaView;
}

/** What one demo account's creation hands to persistence, in one transaction. */
export interface DemoProvisioning {
  demo: DemoAccountState;
  /** "Today" for the sample data: its months end here. */
  today: Date;
}

/** One run of the cleanup job (PFA-340): the accounts deleted, and those that failed and wait for the next run. */
export interface DemoCleanupReport {
  deleted: number;
  failed: { id: string; reason: string }[];
}

/** A sign-in into a demo account: when, and by link or by password. */
export interface DemoSignInAt {
  now: Date;
  method: DemoSignIn;
}
