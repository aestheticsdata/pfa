/** The two populations (PFA-120): a few permanent "daily" bots, and up to the cap of load bots (PFA-128). */
export const BOT_KIND = {
  daily: "daily",
  load: "load",
} as const;

/**
 * Where a bot is in its life. `blocked` is terminal until a human looks: its account cannot sign in
 * (disabled, purged, or refused by the app), and retrying would only hammer the app.
 */
export const BOT_STATE = {
  stopped: "stopped",
  /** A load bot the ramp has not brought up (yet): above the target. */
  queued: "queued",
  sleeping: "sleeping",
  active: "active",
  paused: "paused",
  blocked: "blocked",
} as const;

/**
 * How load bots behave (PFA-128). `daily`: like real users — a few visits a day in waking hours,
 * reading pauses. `burst`: a stress test — a visit every few minutes, day and night, short pauses.
 */
export const LOAD_PACE = {
  daily: "daily",
  burst: "burst",
} as const;

/**
 * The load-bot ceiling (PFA-309). Measured on ks-b: about 2.2 MB of runner memory per bot that has
 * visited, so 2,000 bots hold about 4.4 GB out of the 15 GB the box keeps available. Past that, the
 * runner's in-memory model of each bot would have to change. Throughput stays bounded on its own
 * (50 visits at once, `maxRps`).
 */
export const MAX_BOTS = 2000;
