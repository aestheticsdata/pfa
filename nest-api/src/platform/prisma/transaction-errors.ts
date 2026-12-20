/**
 * What a failed transaction was (PFA-341). Pure functions, so the decisions are unit-tested without
 * a database: which failures are worth one more attempt, and which ones come from the database at
 * all (the others — a domain error, a bug — keep their own response).
 */

/** MySQL/MariaDB error numbers that mean "your transaction lost a fight over a lock". */
export const LOCK_CONFLICT_ERRNO = {
  /** ER_LOCK_DEADLOCK: InnoDB picked this transaction as the victim and rolled it back. */
  deadlock: 1213,
  /** ER_LOCK_WAIT_TIMEOUT: waited `innodb_lock_wait_timeout` seconds (50 by default) for a row lock. */
  lockWaitTimeout: 1205,
} as const;

/** Prisma's own codes. With the MariaDB adapter a deadlock arrives as P2034; 1205 has no P-code. */
export const PRISMA_ERROR_CODE = {
  writeConflict: "P2034",
} as const;

/** The error classes Prisma and its driver adapter throw: anything else did not come from the database. */
const DATABASE_ERROR_NAMES = new Set([
  "PrismaClientKnownRequestError",
  "PrismaClientUnknownRequestError",
  "PrismaClientRustPanicError",
  "PrismaClientInitializationError",
  "DriverAdapterError",
]);

const LOCK_CONFLICT_CODES = new Set<string>([
  PRISMA_ERROR_CODE.writeConflict,
  String(LOCK_CONFLICT_ERRNO.deadlock),
  String(LOCK_CONFLICT_ERRNO.lockWaitTimeout),
]);

/** How deep to follow `cause` / `meta.driverAdapterError`: Prisma wraps the driver's error twice at most. */
const MAX_DEPTH = 4;

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;
}

/** Every code an error carries, the driver's errno included, however Prisma wrapped it. */
function codesOf(error: unknown, depth = 0): string[] {
  const record = asRecord(error);
  if (!record || depth > MAX_DEPTH) return [];
  const own = [record.code, record.originalCode, record.errno]
    .filter((code) => typeof code === "string" || typeof code === "number")
    .map(String);
  const meta = asRecord(record.meta);
  return [...own, ...codesOf(record.cause, depth + 1), ...codesOf(meta?.driverAdapterError, depth + 1)];
}

/** A deadlock or a lock-wait timeout: the database undid the work, and the same work may pass now. */
export function isLockConflict(error: unknown): boolean {
  return codesOf(error).some((code) => LOCK_CONFLICT_CODES.has(code));
}

/** Thrown by Prisma or the driver — as opposed to a domain error or a bug in the work itself. */
export function isDatabaseError(error: unknown): boolean {
  return error instanceof Error && DATABASE_ERROR_NAMES.has(error.name);
}

/**
 * Runs `attempt`, and once more if it failed on a lock conflict. Once only: a second deadlock in a
 * row means real contention, and the user is better told than kept waiting.
 */
export async function retryOnLockConflict<T>(
  attempt: () => Promise<T>,
  onConflict: (error: unknown) => void,
): Promise<T> {
  try {
    return await attempt();
  } catch (error) {
    if (!isLockConflict(error)) throw error;
    onConflict(error);
    return attempt();
  }
}
