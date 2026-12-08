import type { CeilingLimits } from "@core/interfaces/ceilingTypes";
import type { RunnerLimits } from "@core/interfaces/limitTypes";

export interface RunnerConfig {
  controlHost: string;
  controlPort: number;
  controlToken: string;
  stateDir: string;
  limits: RunnerLimits;
  disk: DiskSettings;
  /** The caps of a ceiling test (PFA-310). */
  ceiling: CeilingLimits;
  /** Substrings of the command lines of the app's processes, for the report's "app CPU"; empty = not measured. */
  appProcesses: string[];
}

/** The disk the load bots fill (the app's database and uploads live on it), and how much must stay free. */
export interface DiskSettings {
  path: string;
  minFreeBytes: number;
  checkEveryMs: number;
}
