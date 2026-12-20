import {
  isDatabaseError,
  isLockConflict,
  LOCK_CONFLICT_ERRNO,
  PRISMA_ERROR_CODE,
  retryOnLockConflict,
} from "@db/transaction-errors";

/** An error shaped like Prisma's: a class name, a code, and the driver's error under `meta`. */
function prismaError(name: string, fields: Record<string, unknown>): Error {
  const error = new Error("boom");
  error.name = name;
  Object.assign(error, fields);
  return error;
}

const deadlock = prismaError("PrismaClientKnownRequestError", { code: PRISMA_ERROR_CODE.writeConflict });
const lockWaitTimeout = prismaError("PrismaClientKnownRequestError", {
  code: "P2010",
  meta: { driverAdapterError: { cause: { kind: "mysql", code: LOCK_CONFLICT_ERRNO.lockWaitTimeout } } },
});
const uniqueViolation = prismaError("PrismaClientKnownRequestError", { code: "P2002" });

describe("isLockConflict (PFA-341)", () => {
  it("sees a deadlock as Prisma reports it with the MariaDB adapter (P2034)", () => {
    expect(isLockConflict(deadlock)).toBe(true);
  });

  it("sees a lock-wait timeout buried in the driver's error", () => {
    expect(isLockConflict(lockWaitTimeout)).toBe(true);
  });

  it("sees the raw driver error, by errno or by original code", () => {
    expect(isLockConflict({ name: "DriverAdapterError", cause: { originalCode: "1213" } })).toBe(true);
    expect(isLockConflict({ errno: LOCK_CONFLICT_ERRNO.deadlock })).toBe(true);
  });

  it("leaves every other failure alone", () => {
    expect(isLockConflict(uniqueViolation)).toBe(false);
    expect(isLockConflict(new Error("Deadlock"))).toBe(false);
    expect(isLockConflict(null)).toBe(false);
    expect(isLockConflict("1213")).toBe(false);
  });
});

describe("isDatabaseError (PFA-341)", () => {
  it("knows Prisma's and the adapter's errors", () => {
    expect(isDatabaseError(deadlock)).toBe(true);
    expect(isDatabaseError(prismaError("DriverAdapterError", {}))).toBe(true);
  });

  it("does not claim a domain error or a bug", () => {
    expect(isDatabaseError(new TypeError("x is undefined"))).toBe(false);
    expect(isDatabaseError({ name: "PrismaClientKnownRequestError" })).toBe(false);
  });
});

describe("retryOnLockConflict (PFA-341)", () => {
  it("runs once when the first attempt goes through", async () => {
    const attempt = jest.fn().mockResolvedValue("done");
    const onConflict = jest.fn();

    await expect(retryOnLockConflict(attempt, onConflict)).resolves.toBe("done");
    expect(attempt).toHaveBeenCalledTimes(1);
    expect(onConflict).not.toHaveBeenCalled();
  });

  it("tries once more after a deadlock, and reports it", async () => {
    const attempt = jest.fn().mockRejectedValueOnce(deadlock).mockResolvedValueOnce("done");
    const onConflict = jest.fn();

    await expect(retryOnLockConflict(attempt, onConflict)).resolves.toBe("done");
    expect(attempt).toHaveBeenCalledTimes(2);
    expect(onConflict).toHaveBeenCalledWith(deadlock);
  });

  it("gives up after the second conflict: only one retry", async () => {
    const attempt = jest.fn().mockRejectedValue(lockWaitTimeout);

    await expect(retryOnLockConflict(attempt, jest.fn())).rejects.toBe(lockWaitTimeout);
    expect(attempt).toHaveBeenCalledTimes(2);
  });

  it("never retries a failure a retry would not fix", async () => {
    const attempt = jest.fn().mockRejectedValue(uniqueViolation);

    await expect(retryOnLockConflict(attempt, jest.fn())).rejects.toBe(uniqueViolation);
    expect(attempt).toHaveBeenCalledTimes(1);
  });
});
