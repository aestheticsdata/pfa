import type { BotAction } from "@core/interfaces/actionTypes";
import type { AccountAdmin, AuthSession } from "@core/interfaces/appTypes";
import type { CeilingLimits } from "@core/interfaces/ceilingTypes";
import type { DayActivity } from "@core/interfaces/metricsTypes";
import type { PersistedRunnerState } from "@core/interfaces/runnerTypes";
import type { QuietHours } from "@core/interfaces/timeTypes";

export interface FakeRunnerOptions {
  emails?: string[];
  /** Load bots to add after the daily ones: `load-0`, `load-1`… on the synthetic domain. */
  loadBots?: number;
  maxBots?: number;
  /** A ceiling test's caps (PFA-310); absent = none. */
  ceiling?: CeilingLimits;
  actions?: BotAction<unknown>[];
  authenticate?: (session: AuthSession<unknown>) => Promise<void>;
  /** Default 10 min, PFA's. */
  sessionIdleMs?: number;
  initialState?: PersistedRunnerState;
  saved?: PersistedRunnerState[];
  secretsPath?: string;
  quietHours?: QuietHours;
  accounts?: AccountAdmin<unknown>;
  /** Default `test`: every run replays the same draws. */
  seed?: string;
  initialActivity?: DayActivity;
  savedActivity?: DayActivity[];
}
