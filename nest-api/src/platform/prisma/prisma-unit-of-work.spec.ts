import type { PrismaService } from "@db/prisma.service";
import { PrismaUnitOfWork } from "@db/prisma-unit-of-work";
import { PRISMA_ERROR_CODE } from "@db/transaction-errors";
import { Prisma } from "@generated/prisma/client";
import { NotFoundError } from "@shared-kernel/domain-error";
import { ERROR_CODE, TransactionAborted } from "@shared-kernel/transaction-aborted";
import type { PinoLogger } from "nestjs-pino";

/**
 * The adapter without a database (PFA-341): `$transaction` is faked to hand the callback a
 * transaction client, as Prisma does, and to fail the way the database would.
 */
function prismaError(code: string): Error {
  const error = new Error(`database said ${code}`);
  error.name = "PrismaClientKnownRequestError";
  Object.assign(error, { code });
  return error;
}

function setUp() {
  const tx = { $queryRaw: jest.fn().mockResolvedValue([]) };
  const prisma = {
    $transaction: jest.fn((work: (client: typeof tx) => Promise<unknown>) => work(tx)),
  };
  const logger = { warn: jest.fn(), error: jest.fn() };
  const uow = new PrismaUnitOfWork(prisma as never as PrismaService, logger as never as PinoLogger);
  return { uow, prisma, tx, logger };
}

class MissingThing extends NotFoundError {}

describe("PrismaUnitOfWork (PFA-341)", () => {
  it("hands the repositories the transaction's client inside, the plain client outside", async () => {
    const { uow, prisma, tx } = setUp();

    expect(uow.db).toBe(prisma);
    await uow.run(async () => {
      expect(uow.db).toBe(tx);
    });
    expect(uow.db).toBe(prisma);
  });

  it("asks for REPEATABLE READ explicitly", async () => {
    const { uow, prisma } = setUp();

    await uow.run(async () => "done");

    expect(prisma.$transaction).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({ isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead }),
    );
  });

  it("joins the transaction already open instead of opening a second one", async () => {
    const { uow, prisma } = setUp();

    const result = await uow.run(() => uow.run(async () => "inner"));

    expect(result).toBe("inner");
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it("locks only inside a transaction: in autocommit the lock would be gone at once", async () => {
    const { uow, tx } = setUp();
    const query = Prisma.sql`SELECT ID FROM Spendings WHERE ID = ${"s1"} FOR UPDATE`;

    await uow.lock(query);
    expect(tx.$queryRaw).not.toHaveBeenCalled();

    await uow.run(() => uow.lock(query));
    expect(tx.$queryRaw).toHaveBeenCalledWith(query);
  });

  it("retries once after a deadlock, and the second attempt commits", async () => {
    const { uow, prisma, logger } = setUp();
    prisma.$transaction.mockRejectedValueOnce(prismaError(PRISMA_ERROR_CODE.writeConflict));

    await expect(uow.run(async () => "done")).resolves.toBe("done");
    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
    expect(logger.warn).toHaveBeenCalledTimes(1);
  });

  it("maps a rollback the retry did not fix to TRANSACTION_ABORTED, and logs it", async () => {
    const { uow, prisma, logger } = setUp();
    prisma.$transaction.mockRejectedValue(prismaError(PRISMA_ERROR_CODE.writeConflict));

    const running = uow.run(async () => "never");

    await expect(running).rejects.toBeInstanceOf(TransactionAborted);
    await expect(running).rejects.toMatchObject({ details: { code: ERROR_CODE.transactionAborted } });
    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
    expect(logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ "error.code": ERROR_CODE.transactionAborted }),
      "transaction rolled back",
    );
  });

  it("maps any other database failure without retrying it", async () => {
    const { uow, prisma } = setUp();
    prisma.$transaction.mockRejectedValue(prismaError("P2003"));

    await expect(uow.run(async () => "never")).rejects.toBeInstanceOf(TransactionAborted);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it("lets a domain error through as itself: rolled back, but the client hears the real reason", async () => {
    const { uow, logger } = setUp();
    const missing = new MissingThing("Spending not found");

    await expect(
      uow.run(async () => {
        throw missing;
      }),
    ).rejects.toBe(missing);
    expect(logger.error).not.toHaveBeenCalled();
  });
});
