/**
 * "Find ceiling" (PFA-310): the load bots climb step by step from the target until the server
 * saturates, then stop. Every threshold below is a ratio of what the machine reports at runtime —
 * cores, memory, heap limit, its own first-step latency — never a figure of one machine.
 */

/** The most load bots a ceiling test may bring up: the size of the load-bot pool. */
export const MAX_CEILING_BOTS = 15_000;

export const CEILING_STATUS = {
  running: "running",
  finished: "finished",
} as const;

/** Why a test ended. The ceiling is the last step that ended without one of the breaches. */
export const CEILING_STOP = {
  /** Every step ran clean, up to the operator's maximum. */
  reachedMax: "reached-max",
  aborted: "aborted",
  /** Host CPU above its share for too long. */
  cpu: "cpu",
  /** More runnable work than cores, for too long. */
  load: "load",
  /** Host memory available below its share. */
  memory: "memory",
  /** The next step would take the host's memory below its share. */
  memoryForecast: "memory-forecast",
  /** The runner's own heap near its limit, now or after the next step. */
  runnerHeap: "runner-heap",
  /** p95 latency well above the first step's. */
  latency: "latency",
  errors: "errors",
  disk: "disk",
  /** More bots, no more requests: the server answers no faster. */
  plateau: "plateau",
  /** More bots, no more requests, and the runner's own caps were the bottleneck: not the server's limit. */
  runnerBound: "runner-bound",
  /** No host metrics (not Linux): the test never ramps blind. */
  hostUnavailable: "host-unavailable",
} as const;

export const CEILING_THRESHOLDS = {
  /** Host CPU busy share, over `sustainSamples` samples in a row. */
  cpuMax: 0.85,
  /** 1-minute load average per core, over `sustainSamples` samples in a row. */
  loadPerCoreMax: 1.5,
  sustainSamples: 10,
  /** MemAvailable / MemTotal never goes under this, now or as forecast for the next step. */
  memAvailableMin: 0.1,
  /** Runner heap used / heap limit. */
  heapMax: 0.85,
  /** A step's p95 above this many times the first step's. */
  latencyFactor: 3,
  /** Errors / actions over a step's measure window (the panel's own alert threshold). */
  errorRateMax: 0.03,
  /**
   * Requests gained per bot added, against the step before, as a share of the proportional gain:
   * under this for `plateauSteps` steps in a row, the server is saturated.
   */
  plateauGain: 0.2,
  plateauSteps: 2,
} as const;

/** What the operator may ask for. */
export const CEILING_BOUNDS = {
  stepBotsMin: 50,
  stepBotsMax: 5_000,
  stepSecMin: 30,
  stepSecMax: 600,
} as const;

/** The runner's caps while a test runs: defaults and hard ceilings of `RUNNER_CEILING_*`. */
export const CEILING_CAPS = {
  maxRps: { fallback: 1_000, max: 5_000 },
  maxVisits: { fallback: 1_000, max: 5_000 },
} as const;

/** One host sample every this often while a test runs. */
export const CEILING_SAMPLE_MS = 2_000;
