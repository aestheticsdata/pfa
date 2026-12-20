/**
 * One database transaction around a use case (PFA-341): a driven port, like the repositories.
 *
 * Everything the repositories read and write while `work` runs goes through the same connection,
 * between one `BEGIN` and one `COMMIT`. If `work` throws, the adapter rolls back and nothing it
 * wrote stays. A repository that loads an aggregate inside a unit of work also locks its rows
 * (`SELECT … FOR UPDATE`) until the commit, so two requests editing the same thing take turns.
 *
 * Domain events are published **after** `run` returns: a handler never sees a change that was
 * rolled back. A nested `run` joins the transaction already open. See docs/transactions.md.
 */
export abstract class UnitOfWork {
  abstract run<T>(work: () => Promise<T>): Promise<T>;
}
