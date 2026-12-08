import type { BotAction } from "@core/interfaces/actionTypes";
import type { AppDefinition } from "@core/interfaces/appTypes";
import type { BotSnapshot, LoadPace } from "@core/interfaces/botTypes";
import type { CeilingLimits, CeilingRestore } from "@core/interfaces/ceilingTypes";
import type { RunnerLimits, UploadBudgetSnapshot } from "@core/interfaces/limitTypes";
import type { DayActivity } from "@core/interfaces/metricsTypes";
import type { QuietHours, QuietHoursSnapshot } from "@core/interfaces/timeTypes";
import type { RateLimiter } from "@core/limits/rateLimiter";
import type { UploadBudget } from "@core/limits/uploadBudget";
import type { BotSecrets } from "@core/storage/botSecrets";

/** How load bots come up toward the target: `step` more every `everySec` seconds. */
export interface RampSettings {
  step: number;
  everySec: number;
}

/** What survives a restart: the two switches and the operator's settings. */
export interface PersistedRunnerState {
  /** The "Daily bots" switch; absent = off. */
  dailyEnabled?: boolean;
  disabledBots: string[];
  disabledActions: string[];
  /** Accounts disabled or purged from the back-office: never signed in again (nor re-created). */
  blockedBots?: string[];
  /** Set from the back-office; absent = the app's default. */
  quietHours?: QuietHours;
  /** Load-bot target, ≤ the hard cap; absent = 0. */
  target?: number;
  ramp?: RampSettings;
  /** The "Load bots" switch: off stops every load bot and keeps the target; absent = off. */
  loadEnabled?: boolean;
  /** absent = `daily`. */
  loadPace?: LoadPace;
  /**
   * Set while a ceiling test runs (PFA-310): the settings it replaced. Found at boot, the test died
   * with the process — they are put back and the load bots stay off.
   */
  ceilingRestore?: CeilingRestore;
}

export interface RunnerDeps<TPersona = unknown> {
  app: AppDefinition<TPersona>;
  actions: BotAction<TPersona>[];
  limits: RunnerLimits;
  limiter: RateLimiter;
  uploads: UploadBudget;
  secrets: BotSecrets;
  /** The caps of a ceiling test; absent = no ceiling test, and a load-bot pool of `limits.maxBots`. */
  ceiling?: CeilingLimits;
  initialState: PersistedRunnerState;
  saveState: (state: PersistedRunnerState) => Promise<void>;
  /** The last 24 h as saved before the restart, and where to save it; absent = kept in memory only. */
  initialActivity?: DayActivity;
  saveActivity?: (activity: DayActivity) => Promise<void>;
  /**
   * Mixed into every bot's random draws. Absent = the boot time, so a restart never replays the
   * same visit times; tests pass a fixed one to replay exactly.
   */
  seed?: string;
}

/** Options of a single visit; the CLI shortens the pauses, the scheduler doesn't. */
export interface WakeOptions {
  actions?: number;
  thinkTimeMs?: number;
  /** Run even while the runner is stopped — the CLI's one-off visit, never the scheduler. */
  force?: boolean;
}

/** One ramp decision: who to bring up and who to stop, by id, in order. */
export interface RampPlan {
  spawn: string[];
  despawn: string[];
}

export interface RunnerStatus {
  app: string;
  /** Either switch is on: the daily bots, the load bots, or both. */
  running: boolean;
  dailyEnabled: boolean;
  /** Bots per state. */
  bots: Record<string, number>;
  liveDaily: number;
  totalDaily: number;
  liveLoad: number;
  totalLoad: number;
  /** Load bots asked for, and how many the ramp has brought up so far. */
  target: number;
  spawned: number;
  ramp: RampSettings;
  loadEnabled: boolean;
  loadPace: LoadPace;
  /** Visits in progress right now, and the most the runner lets run at once (backpressure). */
  activeVisits: number;
  maxActiveVisits: number;
  /** Seconds until the ramp adds the next step of load bots; null when there is nothing to ramp. */
  nextStepInSec: number | null;
  actionsPerMin: number;
  errorsPerMin: number;
  requestsPerMin: number;
  /** Requests per second over the last 10 s. */
  rps: number;
  /** The RPS cap made a request wait in the last 10 s. */
  throttled: boolean;
  limits: RunnerLimits;
  /** A ceiling test's caps (PFA-310), `null` when the runner has none; and whether one runs now. */
  ceilingLimits: CeilingLimits | null;
  ceilingActive: boolean;
  uploadBudget: UploadBudgetSnapshot;
  quietHours: QuietHoursSnapshot;
}

export interface RunnerView {
  status: RunnerStatus;
  bots: BotSnapshot[];
}

/** What the ramp decides from: the load bots in ramp order, who is up, and what was asked for. */
export interface RampInput {
  /** Load bots that may run (not blocked), in the order the ramp brings them up. */
  order: string[];
  spawned: ReadonlySet<string>;
  target: number;
  /** The "Load bots" switch. */
  enabled: boolean;
  /** The ramp's interval has elapsed: one more step may come up now. */
  stepDue: boolean;
  step: number;
}
