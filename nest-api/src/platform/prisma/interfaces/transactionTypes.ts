import type { Prisma } from "@generated/prisma/client";

/**
 * What a repository queries through (PFA-341): the open transaction's client inside a unit of work,
 * the plain client outside one. Both answer `db.spendings.findMany(…)` the same way; only the
 * transaction client lacks `$transaction` and `$connect`.
 */
export type Db = Prisma.TransactionClient;
