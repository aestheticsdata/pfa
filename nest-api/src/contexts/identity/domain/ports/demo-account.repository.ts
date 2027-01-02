import type { Account } from "@contexts/identity/domain/account";
import type { DemoAccount } from "@contexts/identity/domain/demo-account";
import type { DemoPasswordSecret, DemoProvisioning } from "@contexts/identity/domain/interfaces/demoAccountTypes";
import type { KeptMailbox, MailboxKept } from "@contexts/identity/domain/interfaces/demoMailboxTypes";
import type { WaitingNews } from "@contexts/identity/domain/interfaces/keepsakeTypes";

/**
 * The recruiter demo accounts (PFA-337): their rows, and the creation of one with its data. Each change that
 * Keepsake shows (PFA-358) also marks the row, in the same transaction: its news then waits to be sent.
 */
export abstract class DemoAccountRepository {
  /** Every row, the deleted ones included: a handful at most, so the rules run in memory. */
  abstract all(): Promise<DemoAccount[]>;
  abstract byId(id: string): Promise<DemoAccount | null>;
  abstract byTokenHash(tokenHash: string): Promise<DemoAccount | null>;
  abstract byUserId(userId: string): Promise<DemoAccount | null>;
  /**
   * The account, its demo row and its sample data, in one transaction: a failure leaves nothing
   * half made.
   */
  abstract provision(account: Account, provisioning: DemoProvisioning): Promise<void>;
  /** The recipient fields and the lifetime, as the admin edited them. */
  abstract save(demo: DemoAccount): Promise<void>;
  /**
   * Tops the sample data up to `today` (PFA-337), from the day after the last seeded one: a demo
   * account only, checked against its flag in the database. Idempotent: an account already up to
   * date, or topped up by a concurrent sign-in, gets nothing. Returns the spendings added.
   */
  abstract topUpSampleData(id: string, today: Date): Promise<number>;
  /**
   * Deletes the demo account's user and every row it owns, in one transaction, scoped by that
   * user's id (PFA-340). Refuses with `NotADemoAccount`, writing nothing, when the user it points at
   * is not flagged demo or is the admin. The demo row stays for the list: `userId` cleared,
   * `deletedAt` set, the link's token forgotten, and its mailbox but for the id. Returns the user id that was deleted, or null when
   * the row was already deleted.
   */
  abstract erase(id: string, at: Date): Promise<string | null>;
  /**
   * A new password for the demo account (PFA-343): the user's hash and the row's cipher, in one
   * transaction. Refuses with `NotADemoAccount`, writing nothing, when the user is not flagged demo
   * or is the admin.
   */
  abstract setPassword(id: string, secret: DemoPasswordSecret): Promise<void>;
  /**
   * Keeps the account's mailbox (PFA-351), over the one it had. When the account was deleted
   * meanwhile only the mailbox's id is kept, and the answer says so.
   */
  abstract keepMailbox(id: string, mailbox: KeptMailbox): Promise<MailboxKept>;
  /** That mailbox is deleted: nothing of it stays on the row. */
  abstract forgetMailbox(id: string, mailboxId: string): Promise<void>;
  /** Sets `firstUsedAt` only if it is still empty, so two first visits at once start one lifetime. */
  abstract markFirstUse(id: string, at: Date): Promise<void>;
  /** The accounts that Keepsake still has to hear of, the deleted ones too. One never told before changed `now`. */
  abstract waitingNews(now: Date): Promise<WaitingNews[]>;
  /** That news needs no more sending. A change made meanwhile still waits. */
  abstract newsSettled(id: string, changedAt: Date): Promise<void>;
}
