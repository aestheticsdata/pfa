import { resolve } from "node:path";
import { MAX_BOTS } from "@core/constants/bot";
import { CEILING_CAPS, MAX_CEILING_BOTS } from "@core/constants/ceiling";

import type { RunnerConfig } from "@core/interfaces/configTypes";

const MIN_TOKEN_LENGTH = 32;

/** A cap read from the environment: lowered at will, never raised above `max`. */
interface CapSetting {
  raw: string | undefined;
  fallback: number;
  max: number;
}
const MB = 1024 * 1024;
const GB = 1024 * MB;

/** Below this much free disk, the load bots stop (PFA-309). */
const DEFAULT_MIN_FREE_GB = 10;
const DISK_CHECK_MS = 30_000;

/**
 * Everything security-relevant comes from the environment and is validated once at boot: a runner
 * with a weak token, no token, or caps out of range refuses to start rather than run unguarded.
 */
export function loadRunnerConfig(env: NodeJS.ProcessEnv): RunnerConfig {
  const controlToken = env.RUNNER_CONTROL_TOKEN ?? "";
  if (controlToken.length < MIN_TOKEN_LENGTH) {
    throw new Error(`RUNNER_CONTROL_TOKEN must be set, ${MIN_TOKEN_LENGTH} characters at least`);
  }
  return {
    // Loopback only: the control API is never reachable from outside the machine.
    controlHost: "127.0.0.1",
    controlPort: positiveInt(env.RUNNER_CONTROL_PORT, 7300),
    controlToken,
    stateDir: resolve(env.RUNNER_STATE_DIR ?? ".runner-state"),
    limits: {
      maxBots: boundedInt({ raw: env.RUNNER_MAX_BOTS, fallback: MAX_BOTS, max: MAX_BOTS }),
      maxRps: boundedInt({ raw: env.RUNNER_MAX_RPS, fallback: 40, max: 200 }),
      uploadBudgetBytes: boundedInt({ raw: env.RUNNER_UPLOAD_BUDGET_MB, fallback: 400, max: 400 }) * MB,
      uploadWindowDays: 365,
    },
    disk: {
      path: env.RUNNER_DISK_PATH || "/",
      minFreeBytes: positiveInt(env.RUNNER_DISK_MIN_FREE_GB, DEFAULT_MIN_FREE_GB) * GB,
      checkEveryMs: DISK_CHECK_MS,
    },
    ceiling: {
      maxBots: boundedInt({ raw: env.RUNNER_CEILING_MAX_BOTS, fallback: MAX_CEILING_BOTS, max: MAX_CEILING_BOTS }),
      maxRps: boundedInt({ raw: env.RUNNER_CEILING_MAX_RPS, ...CEILING_CAPS.maxRps }),
      maxVisits: boundedInt({ raw: env.RUNNER_CEILING_MAX_VISITS, ...CEILING_CAPS.maxVisits }),
    },
    appProcesses: (env.RUNNER_APP_PROCESSES ?? "")
      .split(",")
      .map((needle) => needle.trim())
      .filter(Boolean),
  };
}

function positiveInt(raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw === "") {
    return fallback;
  }
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`Expected a positive integer, got "${raw}"`);
  }
  return value;
}

/** A positive integer that can be lowered by config but never raised above the hard ceiling. */
function boundedInt(bound: CapSetting): number {
  const value = positiveInt(bound.raw, bound.fallback);
  if (value > bound.max) {
    throw new Error(`${value} is above the hard cap of ${bound.max}`);
  }
  return value;
}
