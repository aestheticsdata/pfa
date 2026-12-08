/**
 * The back-office's vocabulary, shared with the front (`bots/front` reads `contracts/` through a
 * path alias). No imports, so the folder stands on its own.
 */

/** A bot's state as the panel shows it (handoff: Running · Degraded · Paused · Queued · Stopped · Blocked). */
export const BOT_VIEW_STATE = {
  running: "running",
  degraded: "degraded",
  paused: "paused",
  queued: "queued",
  stopped: "stopped",
  blocked: "blocked",
} as const;

/**
 * How the load bots behave (PFA-128): like real users (`daily`), or a visit every few minutes day
 * and night (`burst`, a stress test).
 */
export const LOAD_PACE = {
  daily: "daily",
  burst: "burst",
} as const;

/**
 * The load-bot ceiling, the runner's own (`MAX_BOTS` in bots/runner, PFA-309): the panel never asks
 * for more. The runner clamps to its configured cap anyway.
 */
export const MAX_LOAD_BOTS = 2000;

/**
 * "Find ceiling" (PFA-310), the runner's own vocabulary (`bots/runner/src/core/constants/ceiling.ts`):
 * the load bots climb a step at a time until the server saturates, then stop.
 */
export const MAX_CEILING_BOTS = 15_000;

export const CEILING_STATUS = {
  running: "running",
  finished: "finished",
} as const;

/** Why a test ended. */
export const CEILING_STOP = {
  reachedMax: "reached-max",
  aborted: "aborted",
  cpu: "cpu",
  load: "load",
  memory: "memory",
  memoryForecast: "memory-forecast",
  runnerHeap: "runner-heap",
  latency: "latency",
  errors: "errors",
  disk: "disk",
  plateau: "plateau",
  runnerBound: "runner-bound",
  hostUnavailable: "host-unavailable",
} as const;

/** What the operator may ask for; the runner checks them again. */
export const CEILING_BOUNDS = {
  stepBotsMin: 50,
  stepBotsMax: 5_000,
  stepSecMin: 30,
  stepSecMax: 600,
} as const;

/** The two populations: 4 permanent bots, and up to `MAX_LOAD_BOTS` load bots. */
export const BOT_KIND = {
  daily: "daily",
  load: "load",
} as const;

export const INCIDENT_STATUS = {
  open: "open",
  acknowledged: "acknowledged",
  disabled: "disabled",
  purged: "purged",
} as const;

/** How a compromised account is closed. */
export const ACCOUNT_CLOSURE = {
  disable: "disable",
  purge: "purge",
} as const;

/** The Bots page's population filter. */
export const POPULATION = {
  all: "all",
  daily: "daily",
  load: "load",
} as const;

export const BOTS_PAGE_SIZE = 20;
