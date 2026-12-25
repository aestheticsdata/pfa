import type { DemoMailbox } from "@src/schemas/demoAccounts";

/** What the "copy message" of a generated demo account is made of (PFA-337). */
export interface DemoShareMessage {
  url: string;
  login: string;
  password: string;
  /** The account's lifetime, already written out ("7 j"). */
  duration: string;
  /** Its mailbox, when it has one (PFA-351). */
  mailbox: DemoMailbox | null;
}

/** A noun of the activity log, with what agreement needs (PFA-339). */
export interface NounWords {
  one: string;
  many: string;
  feminine: boolean;
}
