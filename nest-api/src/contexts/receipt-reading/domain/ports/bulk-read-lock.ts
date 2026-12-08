/**
 * One reader per user's bulk-read queue across every API process (PFA-312). In one process the
 * service's own `reading` set was enough; with several, two workers would each drain the same
 * queue and read every receipt twice.
 */
export abstract class BulkReadLock {
  /** Takes the user's reader role; `false` when another process already holds it. */
  abstract acquire(ownerId: string): Promise<boolean>;
  /** Keeps the role while the queue is being read, receipt after receipt. */
  abstract renew(ownerId: string): Promise<void>;
  abstract release(ownerId: string): Promise<void>;
}
