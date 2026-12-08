import type { RunnerLimits } from "@core/interfaces/limitTypes";

export interface RunnerConfig {
  controlHost: string;
  controlPort: number;
  controlToken: string;
  stateDir: string;
  limits: RunnerLimits;
  disk: DiskSettings;
}

/** The disk the load bots fill (the app's database and uploads live on it), and how much must stay free. */
export interface DiskSettings {
  path: string;
  minFreeBytes: number;
  checkEveryMs: number;
}
