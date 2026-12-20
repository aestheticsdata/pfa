import type { Account } from "@contexts/identity/domain/account";
import type { DemoAccount } from "@contexts/identity/domain/demo-account";
import type { DemoProvisioning } from "@contexts/identity/domain/interfaces/demoAccountTypes";

/** The recruiter demo accounts (PFA-337): their rows, and the creation of one with its data. */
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
  /** Sets `firstUsedAt` only if it is still empty, so two first visits at once start one lifetime. */
  abstract markFirstUse(id: string, at: Date): Promise<void>;
}
