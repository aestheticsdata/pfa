import { statfs } from "node:fs/promises";
import { logger } from "@core/log/logger";

import type { Runner } from "@core/engine/runner";
import type { DiskGuardOptions, DiskGuardSnapshot, FreeBytesReader } from "@core/interfaces/limitTypes";

/**
 * Keeps the load bots off a nearly full disk (PFA-309). Every bot write lands on the app's disk
 * (rows, receipts, logs); below `minFreeBytes` free, the load bots stop, and they cannot be switched
 * back on until the disk has room again. Daily bots are not touched: four of them write next to nothing.
 */
export class DiskGuard {
  private freeBytes: number | null = null;

  constructor(private readonly options: DiskGuardOptions) {}

  /** Reads the disk again. A failed reading keeps the last one: the guard never trips on a glitch. */
  async check() {
    try {
      this.freeBytes = await this.options.readFreeBytes();
    } catch (error) {
      logger.warn("disk not read", { error: String(error) });
    }
    return this.isLow();
  }

  isLow() {
    return this.freeBytes !== null && this.freeBytes < this.options.minFreeBytes;
  }

  snapshot(): DiskGuardSnapshot {
    return { freeBytes: this.freeBytes, minFreeBytes: this.options.minFreeBytes, low: this.isLow() };
  }
}

/** The space an unprivileged process may still use on the disk that holds `path`. */
export function freeBytesOf(path: string): FreeBytesReader {
  return async () => {
    const stats = await statfs(path);
    return stats.bavail * stats.bsize;
  };
}

/** One round: reads the disk, and stops the load bots if it is low and they are on. */
export async function enforceDiskGuard<TPersona>(guard: DiskGuard, runner: Runner<TPersona>) {
  if (!(await guard.check()) || !runner.status().loadEnabled) return false;
  await runner.setLoadEnabled(false);
  logger.warn("load bots stopped: disk low", {
    "event.kind": "alert",
    "event.action": "disk-low",
    ...guard.snapshot(),
  });
  return true;
}
