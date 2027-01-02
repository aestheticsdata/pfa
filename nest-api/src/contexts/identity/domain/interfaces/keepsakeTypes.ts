import type { DemoAccount } from "@contexts/identity/domain/demo-account";
import type { KEEPSAKE_OUTCOME } from "@contexts/identity/domain/keepsake";

export type KeepsakeOutcome = (typeof KEEPSAKE_OUTCOME)[keyof typeof KEEPSAKE_OUTCOME];

export interface KeepsakeAnswer {
  outcome: KeepsakeOutcome;
  /** How long Keepsake asks to wait, when it says so. */
  retryAfterMs: number | null;
}

/** A demo account that Keepsake still has to hear of, as it is now (PFA-358). */
export interface WaitingNews {
  demo: DemoAccount;
  /** When it last changed: the same at each new try. */
  changedAt: Date;
}

/** What opens the account. Undefined: PFA can no longer read it, and Keepsake keeps the one it has. Null: there is none. */
export interface SecretsForKeepsake {
  password?: string;
  /** The demo link's path: the adapter puts the site's origin in front. */
  linkPath?: string;
  mailboxAddress?: string | null;
  mailboxLink?: string | null;
  mailboxPassword?: string | null;
}

export interface NewsForKeepsake {
  externalId: string;
  happenedAt: Date;
  name: string;
  signIn: string;
  createdAt: Date;
  /** Null while the link was never used: the account has no end yet. */
  endsAt: Date | null;
  secrets: SecretsForKeepsake;
}

export interface DeletionForKeepsake {
  externalId: string;
  happenedAt: Date;
}

/** News that Keepsake did not take, and when to try it again. */
export interface NewsDelay {
  /** Of which change: a newer one does not wait. */
  changedAt: number;
  tries: number;
  until: number;
}
