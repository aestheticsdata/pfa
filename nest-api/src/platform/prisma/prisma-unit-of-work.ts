import { AsyncLocalStorage } from "node:async_hooks";
import type { Db } from "@db/interfaces/transactionTypes";
import { PrismaService } from "@db/prisma.service";
import { isDatabaseError, retryOnLockConflict } from "@db/transaction-errors";
import { Prisma } from "@generated/prisma/client";
import { Injectable } from "@nestjs/common";
import { ERROR_CODE, TransactionAborted } from "@shared-kernel/transaction-aborted";
import { UnitOfWork } from "@shared-kernel/unit-of-work";
import { InjectPinoLogger, PinoLogger } from "nestjs-pino";

/**
 * Prisma's interactive transaction behind the `UnitOfWork` port (PFA-341).
 *
 * `prisma.$transaction(async (tx) => …)` opens `BEGIN`, hands `tx` — a client bound to that one
 * connection — to the callback, and sends `COMMIT` when it resolves or `ROLLBACK` when it throws.
 * The repositories never receive `tx` as a parameter: it travels in an `AsyncLocalStorage` for the
 * duration of the callback, and `db` returns it. Outside a unit of work `db` is the plain client,
 * each statement its own autocommit transaction, as before.
 */
@Injectable()
export class PrismaUnitOfWork extends UnitOfWork {
  private readonly open = new AsyncLocalStorage<Db>();

  constructor(
    private readonly prisma: PrismaService,
    @InjectPinoLogger(PrismaUnitOfWork.name) private readonly logger: PinoLogger,
  ) {
    super();
  }

  /** The client to query through right now: the open transaction's, else the plain one. */
  get db(): Db {
    return this.open.getStore() ?? this.prisma;
  }

  async run<T>(work: () => Promise<T>): Promise<T> {
    // Nested: join the transaction already open. Only the outermost one commits, and retries.
    if (this.open.getStore()) return work();
    try {
      return await retryOnLockConflict(
        () => this.transaction(work),
        (error) => this.logger.warn({ err: error }, "transaction rolled back by a lock conflict, retrying once"),
      );
    } catch (error) {
      // A domain error (not found, conflict…) or a bug: rolled back all the same, reported as itself.
      if (!isDatabaseError(error)) throw error;
      this.logger.error({ err: error, "error.code": ERROR_CODE.transactionAborted }, "transaction rolled back");
      throw new TransactionAborted();
    }
  }

  /**
   * Locks the rows `query` selects until the commit: `query` ends in `FOR UPDATE`. Outside a unit of
   * work it does nothing — in autocommit the lock would be released the moment it was taken.
   */
  async lock(query: Prisma.Sql): Promise<void> {
    const tx = this.open.getStore();
    if (tx) await tx.$queryRaw(query);
  }

  private transaction<T>(work: () => Promise<T>): Promise<T> {
    return this.prisma.$transaction((tx) => this.open.run(tx, work), {
      // InnoDB's default, named so nobody has to know it: a transaction reads one snapshot
      // throughout, and `FOR UPDATE` reads the latest committed row and locks it.
      isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
      // Waiting for a free pooled connection, then for the work itself, before Prisma gives up.
      maxWait: 5_000,
      timeout: 15_000,
    });
  }
}
