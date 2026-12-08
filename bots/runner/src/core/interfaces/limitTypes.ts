/** Hard caps, from the runner's environment only — nothing the control API can raise. */
export interface RunnerLimits {
  maxBots: number;
  maxRps: number;
  uploadBudgetBytes: number;
  uploadWindowDays: number;
}

export interface UploadEntry {
  at: number;
  bytes: number;
}

export interface UploadBudgetOptions {
  budgetBytes: number;
  windowMs: number;
  entries: UploadEntry[];
  /** Called with the ledger after every change, to persist it. */
  onChange?: (entries: UploadEntry[]) => void;
}

export interface UploadBudgetSnapshot {
  budgetBytes: number;
  usedBytes: number;
  remainingBytes: number;
  uploadsThisWeek: number;
  bytesThisWeek: number;
  /** Days the week's figures cover, 1 to 7: shorter while the ledger is under a week old. */
  weekSpanDays: number;
}

/** A clock in milliseconds, injectable so limits can be tested over a simulated year. */
export type Clock = () => number;

/** Reads the free space, in bytes, left to an unprivileged process on the watched disk. */
export type FreeBytesReader = () => Promise<number>;

export interface DiskGuardOptions {
  /** Below this, the load bots stop and cannot be switched back on. */
  minFreeBytes: number;
  readFreeBytes: FreeBytesReader;
}

export interface DiskGuardSnapshot {
  /** `null` until the first reading. */
  freeBytes: number | null;
  minFreeBytes: number;
  low: boolean;
}
