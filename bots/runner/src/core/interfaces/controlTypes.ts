import type { Runner } from "@core/engine/runner";
import type { DiskGuard } from "@core/limits/diskGuard";

export interface ControlServerOptions<TPersona = unknown> {
  runner: Runner<TPersona>;
  token: string;
  /** While the disk is low, the load bots cannot be switched on. */
  disk?: DiskGuard;
}
