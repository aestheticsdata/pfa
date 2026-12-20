import { ConflictError } from "@shared-kernel/domain-error";

/** Machine-readable codes some error bodies carry next to `message`, for the front to act on. */
export const ERROR_CODE = {
  transactionAborted: "TRANSACTION_ABORTED",
} as const;

/**
 * The database rolled a transaction back and a retry did not get through either (PFA-341): a
 * deadlock, a lock held too long, a lost connection. Nothing was written. The client gets a 409
 * with `code: "TRANSACTION_ABORTED"` and tells the user to try again.
 */
export class TransactionAborted extends ConflictError {
  constructor() {
    super("Operation not completed, nothing was changed. Please try again.", {
      code: ERROR_CODE.transactionAborted,
    });
  }
}
