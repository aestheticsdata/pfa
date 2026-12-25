import type { DEMO_STATUS, LIFETIME_PRESETS, LIFETIME_UNIT } from "@components/admin/config/demoAccounts";
import type { DemoAccount, DemoMailbox } from "@src/schemas/demoAccounts";

export type DemoStatus = (typeof DEMO_STATUS)[keyof typeof DEMO_STATUS];
export type LifetimeUnit = (typeof LIFETIME_UNIT)[keyof typeof LIFETIME_UNIT];
export type LifetimePreset = keyof typeof LIFETIME_PRESETS;

/** A custom lifetime as the form holds it: a whole number of hours or days. */
export interface LifetimeInput {
  value: number;
  unit: LifetimeUnit;
}

/** The words a duration is written with, in the active locale. */
export interface DurationWords {
  days: (n: number) => string;
  hours: (n: number) => string;
  lessThanHour: string;
}

/** What a row's fallback name is made of when nothing identifies it. */
export type FallbackName = (number: number, date: string) => string;

/** The recipient fields and lifetime the generate / edit form sends; blank fields go as null. */
export interface DemoAccountFields {
  label: string | null;
  recipientName: string | null;
  linkedinUrl: string | null;
  contactEmail: string | null;
  notes: string | null;
  lifetimeHours: number;
}

/** The form's raw values, before blanks become null. */
export interface DemoAccountFormValues {
  label: string;
  recipientName: string;
  linkedinUrl: string;
  contactEmail: string;
  notes: string;
  lifetimeHours: number;
}

/** One demo account, with the name it is shown under. */
export interface DemoAccountTarget {
  account: DemoAccount;
  name: string;
}

/** The account a mailbox is shown for; undefined when the API has no mail settings (PFA-351). */
export interface DemoMailboxTarget {
  accountId: string;
  mailbox: DemoMailbox | null | undefined;
}

/** A demo account's mailbox on a screen, and the request for one when it has none (PFA-351). */
export interface DemoMailboxControl {
  /** False when the API has no mail settings: then nothing is said of a mailbox. */
  offered: boolean;
  mailbox: DemoMailbox | null;
  request: () => void;
  isRequesting: boolean;
  hasFailed: boolean;
}

/** The parts that show it. */
export interface DemoMailboxProps {
  demoMailbox: DemoMailboxControl;
}

/** What was obtained on the screen since the list was read: it replaces the listed one. */
export interface DemoShareUpdate {
  password?: string | null;
  mailbox?: DemoMailbox | null;
}

/** One row of the admin list, with the name it is shown under. */
export interface DemoAccountRowProps extends DemoAccountTarget {
  onEdit: (account: DemoAccount) => void;
  /** The phone card: copy the link, password and message from icons, its row having no access line. */
  withCopyIcons?: boolean;
  /** Show the activity icon; the phone card has its own labelled "Activity" button instead. */
  withActivity?: boolean;
}
