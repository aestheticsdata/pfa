import { CEILING_STOP, CEILING_THRESHOLDS } from "@core/constants/ceiling";

import type {
  Breach,
  CeilingStep,
  ForecastCheck,
  InstantCheck,
  StepCheck,
  StepMeasures,
} from "@core/interfaces/ceilingTypes";

const T = CEILING_THRESHOLDS;

/**
 * Checked at every host reading, mid-step: what must stop the test now rather than at the end of
 * the step. CPU and load only count once they have held for `sustainSamples` readings in a row.
 */
export function instantBreach(check: InstantCheck): Breach | null {
  if (check.diskLow) {
    return { reason: CEILING_STOP.disk, detail: "free disk under the disk guard's threshold" };
  }
  const latest = check.samples.at(-1);
  if (!latest) return null;
  const memShare = latest.memAvailableBytes / latest.memTotalBytes;
  if (memShare < T.memAvailableMin) {
    return { reason: CEILING_STOP.memory, detail: `${percent(memShare)} of the host's memory available` };
  }
  const heapShare = latest.heapUsedBytes / latest.heapLimitBytes;
  if (heapShare > T.heapMax) {
    return { reason: CEILING_STOP.runnerHeap, detail: `runner heap at ${percent(heapShare)} of its limit` };
  }
  const recent = check.samples.slice(-T.sustainSamples);
  if (recent.length < T.sustainSamples) return null;
  if (recent.every((sample) => sample.cpu > T.cpuMax)) {
    return { reason: CEILING_STOP.cpu, detail: `host CPU above ${percent(T.cpuMax)} for ${recent.length} readings` };
  }
  if (recent.every((sample) => sample.load1 / sample.cores > T.loadPerCoreMax)) {
    return {
      reason: CEILING_STOP.load,
      detail: `load above ${T.loadPerCoreMax} per core (${latest.cores} cores) for ${recent.length} readings`,
    };
  }
  return null;
}

/** A step's measures, boiled down to one row of the report. */
export function summarizeStep(measures: StepMeasures): CeilingStep {
  const { samples, load } = measures;
  const last = samples.at(-1);
  const appShares = samples.map((sample) => sample.appCpu).filter((share): share is number => share !== null);
  const attempts = load.actions + load.errors;
  return {
    index: measures.index,
    bots: measures.bots,
    startedAt: new Date(measures.startedAt).toISOString(),
    endedAt: new Date(measures.endedAt).toISOString(),
    live: load.live,
    rps: load.rps,
    p50: load.p50,
    p95: load.p95,
    errorRate: attempts === 0 ? 0 : load.errors / attempts,
    cpu: mean(samples.map((sample) => sample.cpu)),
    cpuPeak: Math.max(0, ...samples.map((sample) => sample.cpu)),
    loadPerCore: mean(samples.map((sample) => sample.load1 / sample.cores)),
    memAvailable: last ? last.memAvailableBytes / last.memTotalBytes : 1,
    runnerCpu: mean(samples.map((sample) => sample.runnerCpu)),
    appCpu: appShares.length > 0 ? mean(appShares) : null,
    rssBytes: last?.rssBytes ?? 0,
    heapUsedBytes: last?.heapUsedBytes ?? 0,
    heapLimitBytes: last?.heapLimitBytes ?? 0,
    runnerBound: load.throttled || load.activeVisits >= load.maxActiveVisits,
    breach: null,
  };
}

/**
 * Checked when a step ends: errors, latency against the first step, and the plateau — more bots
 * for no more requests. A plateau while the runner was its own bottleneck is reported as such: it
 * says nothing about the server.
 */
export function stepBreach(check: StepCheck): Breach | null {
  const { step, baselineP95, previous } = check;
  if (step.errorRate > T.errorRateMax) {
    return { reason: CEILING_STOP.errors, detail: `${percent(step.errorRate)} of actions failed` };
  }
  if (baselineP95 !== null && baselineP95 > 0 && step.p95 > baselineP95 * T.latencyFactor) {
    return {
      reason: CEILING_STOP.latency,
      detail: `p95 ${Math.round(step.p95)} ms, over ${T.latencyFactor}× the first step's ${Math.round(baselineP95)} ms`,
    };
  }
  const chain = [...previous.slice(-T.plateauSteps), step];
  if (chain.length <= T.plateauSteps) return null;
  const flat = chain.slice(1).every((current, i) => {
    const gain = throughputGain(chain[i] as CeilingStep, current);
    return gain !== null && gain < T.plateauGain;
  });
  if (!flat) return null;
  return step.runnerBound
    ? { reason: CEILING_STOP.runnerBound, detail: "requests stopped rising: the runner's own caps were the limit" }
    : { reason: CEILING_STOP.plateau, detail: `requests stopped rising at ${Math.round(step.rps)} rps` };
}

/**
 * Whether the next step still fits: the memory and runner heap each bot has cost so far, projected
 * onto the bots the next step adds. Nothing to project before the bots have grown.
 */
export function forecastBreach(check: ForecastCheck): Breach | null {
  const { first, last, nextBots, memTotalBytes } = check;
  const grown = last.live - first.live;
  const added = nextBots - last.live;
  if (grown <= 0 || added <= 0) return null;

  const heapPerBot = Math.max(0, (last.heapUsedBytes - first.heapUsedBytes) / grown);
  const nextHeapShare = (last.heapUsedBytes + heapPerBot * added) / last.heapLimitBytes;
  if (nextHeapShare > T.heapMax) {
    return {
      reason: CEILING_STOP.runnerHeap,
      detail: `${nextBots} bots would take the runner heap to ${percent(nextHeapShare)} of its limit`,
    };
  }
  const memPerBot = Math.max(0, ((first.memAvailable - last.memAvailable) * memTotalBytes) / grown);
  const nextMemShare = (last.memAvailable * memTotalBytes - memPerBot * added) / memTotalBytes;
  if (nextMemShare < T.memAvailableMin) {
    return {
      reason: CEILING_STOP.memoryForecast,
      detail: `${nextBots} bots would leave ${percent(Math.max(0, nextMemShare))} of the host's memory available`,
    };
  }
  return null;
}

/**
 * Requests gained against bots added, both relative to the step before: 1 = throughput follows the
 * bots, 0 = flat. `null` when the step added no bot or the one before sent nothing.
 */
export function throughputGain(before: CeilingStep, after: CeilingStep): number | null {
  if (before.rps <= 0 || before.live <= 0 || after.live <= before.live) return null;
  return (after.rps - before.rps) / before.rps / ((after.live - before.live) / before.live);
}

function mean(values: number[]): number {
  return values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length;
}

function percent(share: number): string {
  return `${Math.round(share * 100)}%`;
}
