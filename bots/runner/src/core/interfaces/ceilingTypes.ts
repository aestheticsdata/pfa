import type { CEILING_STATUS, CEILING_STOP } from "@core/constants/ceiling";
import type { Runner } from "@core/engine/runner";
import type { LoadPace } from "@core/interfaces/botTypes";
import type { RampSettings } from "@core/interfaces/runnerTypes";
import type { DiskGuard } from "@core/limits/diskGuard";

export type CeilingStatus = (typeof CEILING_STATUS)[keyof typeof CEILING_STATUS];
export type CeilingStop = (typeof CEILING_STOP)[keyof typeof CEILING_STOP];

/** What the operator asks for: from `startBots`, `stepBots` more every `stepSec`, up to `maxBots`. */
export interface CeilingSettings {
  startBots: number;
  maxBots: number;
  stepBots: number;
  stepSec: number;
}

/** The runner's caps while a test runs, from its environment: above the everyday ones, still bounded. */
export interface CeilingLimits {
  maxBots: number;
  maxRps: number;
  maxVisits: number;
}

/** What the runner was set to before a test, put back when it ends — even after a restart mid-test. */
export interface CeilingRestore {
  target?: number;
  loadPace?: LoadPace;
  loadEnabled?: boolean;
  ramp?: RampSettings;
}

/** Cumulative CPU time from `/proc/stat`'s first line, in ticks. */
export interface CpuTicks {
  busy: number;
  total: number;
}

export interface MemInfo {
  totalBytes: number;
  availableBytes: number;
}

/** The runner process itself, as Node reports it. */
export interface SelfUsage {
  /** CPU time used since the process started, in microseconds (user + system). */
  cpuMicros: number;
  rssBytes: number;
  heapUsedBytes: number;
  heapLimitBytes: number;
}

/** Where the sampler reads from: `/proc` on Linux, a fake in tests. */
export interface HostSource {
  readText: (path: string) => Promise<string>;
  listPids: () => Promise<string[]>;
  self: () => SelfUsage;
  /** Cores this process may use. */
  cores: () => number;
}

export interface HostSamplerOptions {
  source: HostSource;
  /** Substrings of a process's command line that make it part of the app under test (`RUNNER_APP_PROCESSES`). */
  appProcesses: string[];
  clock?: () => number;
}

/** One reading of the machine. CPU figures are shares of every core, 0 to 1, since the previous reading. */
export interface HostSample {
  at: number;
  cores: number;
  cpu: number;
  load1: number;
  memTotalBytes: number;
  memAvailableBytes: number;
  runnerCpu: number;
  /** `null` when no app process is configured or none was found. */
  appCpu: number | null;
  rssBytes: number;
  heapUsedBytes: number;
  heapLimitBytes: number;
}

/** What the runner sent over a window: the server's side of a step. */
export interface LoadWindow {
  requests: number;
  rps: number;
  p50: number;
  p95: number;
  actions: number;
  errors: number;
  /** The runner's own request cap made a request wait. */
  throttled: boolean;
  /** Load bots up, and visits in progress against the pool's size. */
  live: number;
  activeVisits: number;
  maxActiveVisits: number;
}

/** One step of a test, as measured over its window. */
export interface CeilingStep {
  index: number;
  bots: number;
  startedAt: string;
  endedAt: string;
  live: number;
  rps: number;
  p50: number;
  p95: number;
  errorRate: number;
  cpu: number;
  cpuPeak: number;
  loadPerCore: number;
  /** MemAvailable / MemTotal at the end of the step. */
  memAvailable: number;
  runnerCpu: number;
  appCpu: number | null;
  rssBytes: number;
  heapUsedBytes: number;
  heapLimitBytes: number;
  /** The runner was its own bottleneck: request cap hit, or the visit pool full. */
  runnerBound: boolean;
  /** Why this step ended the test; `null` = clean. */
  breach: CeilingStop | null;
}

export interface CeilingReport {
  status: CeilingStatus;
  settings: CeilingSettings;
  startedAt: string;
  endedAt: string | null;
  stopReason: CeilingStop | null;
  /** What tripped, in words, for the panel. */
  stopDetail: string | null;
  /** Bots of the last clean step: the measured ceiling. `null` until a step ends clean. */
  ceilingBots: number | null;
  baselineP95: number | null;
  cores: number;
  memTotalBytes: number;
  steps: CeilingStep[];
  /** The step in progress. */
  current: CeilingCurrentStep | null;
}

/** Which step comes up next, and with how many bots. */
export interface CeilingStepStart {
  index: number;
  bots: number;
}

/** The step in progress: when it ends, and the last reading of the machine. */
export interface CeilingCurrentStep extends CeilingStepStart {
  endsAt: string;
  host: HostSample | null;
}

/** A breach and what tripped it. */
export interface Breach {
  reason: CeilingStop;
  detail: string;
}

/** The instant guards' input: the readings so far, newest last, and the disk guard. */
export interface InstantCheck {
  samples: HostSample[];
  diskLow: boolean;
}

/** A finished step against the first one and the ones before it. */
export interface StepCheck {
  step: CeilingStep;
  baselineP95: number | null;
  previous: CeilingStep[];
}

/** Whether the next step fits: what the steps so far cost per bot, projected onto the next one. */
export interface ForecastCheck {
  first: CeilingStep;
  last: CeilingStep;
  nextBots: number;
  memTotalBytes: number;
}

/** A step's raw measures: the host readings of its window and what the runner sent over it. */
export interface StepMeasures {
  index: number;
  bots: number;
  startedAt: number;
  endedAt: number;
  samples: HostSample[];
  load: LoadWindow;
}

/** Anything that reads the machine: the `/proc` sampler, a fake in tests. */
export interface HostProbe {
  sample: () => Promise<HostSample>;
}

export interface CeilingTestDeps<TPersona = unknown> {
  runner: Runner<TPersona>;
  probe: HostProbe;
  limits: CeilingLimits;
  disk?: DiskGuard;
  /** The last test's report as saved, and where to save the next ones. */
  initialReport: CeilingReport | null;
  saveReport: (report: CeilingReport) => Promise<void>;
  clock?: () => number;
}
