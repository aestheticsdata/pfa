/**
 * The API on several processes, only while the load needs them (PFA-312).
 *
 * With `PFA_API_MAX_WORKERS` above 1, `main.ts` starts a primary process that serves nothing
 * itself: it forks one worker (the Nest app), measures how busy the workers' event loops are, and
 * adds a worker when they are saturated, removes one when they are idle again. Day to day — one
 * real user — that is one worker, as before; a load test grows it up to the max.
 */

/** Messages between the primary and its workers, over the cluster IPC channel. */
export const CLUSTER_MESSAGE = {
  loadRequest: "pfa.cluster.load-request",
  loadReport: "pfa.cluster.load-report",
  metricsRequest: "pfa.cluster.metrics-request",
  metricsReport: "pfa.cluster.metrics-report",
  /** From a worker: "aggregate everyone's metrics for me", answered with `metricsText`. */
  metricsAsk: "pfa.cluster.metrics-ask",
  metricsText: "pfa.cluster.metrics-text",
  /** From a worker: a call to an outside service has ended, and the primary counts it for Zeus (PFA-356). */
  externalCall: "pfa.cluster.external-call",
} as const;

export const SCALE_DECISION = {
  up: "up",
  down: "down",
  hold: "hold",
} as const;

/**
 * When to add or remove a worker. Ratios of event-loop utilisation (0 = idle, 1 = never idle), so
 * nothing depends on the machine: a busy loop is busy on any CPU.
 */
export const SCALING = {
  /** How often the primary asks each worker how busy it has been. */
  sampleMs: 5_000,
  /** A worker that has not answered by then counts as saturated: it could not even reply. */
  replyTimeoutMs: 1_000,
  /** Add a worker when the mean utilisation stays above this… */
  upUtilization: 0.75,
  /** …for this many samples in a row (15 s). */
  upSamples: 3,
  /**
   * Remove one when the others could absorb its share and stay below this — the mean scaled by
   * n / (n − 1) — …
   */
  downUtilization: 0.5,
  /** …for this many samples in a row (60 s): slower down than up, so it never flaps. */
  downSamples: 12,
  /** No second change before the first one has had time to show in the samples. */
  cooldownMs: 30_000,
  /** A worker that crashes is replaced after this pause, so a crash loop cannot spin a core. */
  respawnDelayMs: 1_000,
} as const;

/**
 * Set to "1" on exactly one worker — the scheduled jobs (database backup) run there only, never
 * once per worker. The primary never removes that worker when it scales down; if it crashes, its
 * replacement inherits the role.
 */
export const CRON_LEADER_ENV = "PFA_CRON_LEADER";
