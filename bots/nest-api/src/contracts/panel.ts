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
