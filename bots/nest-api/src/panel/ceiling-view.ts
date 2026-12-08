import { CEILING_STOP } from "#app/contracts/panel.js";

import type {
  CeilingAppBoundView,
  CeilingHostView,
  CeilingStepView,
  CeilingView,
} from "#app/contracts/interfaces/panelTypes.js";
import type {
  RunnerCeilingReport,
  RunnerCeilingStep,
  RunnerHostSample,
} from "#app/runner/interfaces/runnerApiTypes.js";

const MB = 1024 ** 2;
const GB = 1024 ** 3;

const percent = (share: number): number => Math.round(share * 1000) / 10;

/** Stops that say "too slow" rather than "the machine is full": the app may be the limit. */
const APP_LIMITED_STOPS = new Set<string>([CEILING_STOP.latency, CEILING_STOP.errors, CEILING_STOP.plateau]);

/** Under this host CPU, a slow-down is not the machine's doing (PFA-312). */
const APP_BOUND_HOST_CPU_MAX = 0.5;
const oneDecimal = (value: number): number => Math.round(value * 10) / 10;

/** The runner's report as the panel reads it (PFA-310): shares as percents, memory in MB / GB. */
export function ceilingView(report: RunnerCeilingReport): CeilingView {
  return {
    status: report.status,
    settings: report.settings,
    startedAt: report.startedAt,
    endedAt: report.endedAt,
    stopReason: report.stopReason,
    stopDetail: report.stopDetail,
    ceilingBots: report.ceilingBots,
    baselineP95: report.baselineP95 === null ? null : Math.round(report.baselineP95),
    cores: report.cores,
    memTotalGB: oneDecimal(report.memTotalBytes / GB),
    steps: report.steps.map((step) => ceilingStepView(step, report.cores)),
    current: report.current && {
      index: report.current.index,
      bots: report.current.bots,
      endsAt: report.current.endsAt,
      host: report.current.host && ceilingHostView(report.current.host),
    },
    appBound: appBound(report),
  };
}

/**
 * The first test on ks-b stopped on latency with the host at 27 % CPU: the API ran on one process
 * and one process uses one core. Said outright rather than left for the reader to work out from
 * "app 13.6 %" on 8 cores.
 */
function appBound(report: RunnerCeilingReport): CeilingAppBoundView | null {
  const last = report.steps.at(-1);
  if (!report.stopReason || !APP_LIMITED_STOPS.has(report.stopReason)) return null;
  if (!last || last.appCpu === null || last.cpu >= APP_BOUND_HOST_CPU_MAX) return null;
  return { appCores: oneDecimal(last.appCpu * report.cores), hostCpu: percent(last.cpu) };
}

export function ceilingStepView(step: RunnerCeilingStep, cores: number): CeilingStepView {
  return {
    index: step.index,
    bots: step.bots,
    live: step.live,
    rps: oneDecimal(step.rps),
    p50: Math.round(step.p50),
    p95: Math.round(step.p95),
    errorRate: percent(step.errorRate),
    cpu: percent(step.cpu),
    cpuPeak: percent(step.cpuPeak),
    loadPerCore: Math.round(step.loadPerCore * 100) / 100,
    memAvailable: percent(step.memAvailable),
    runnerCpu: percent(step.runnerCpu),
    appCpu: step.appCpu === null ? null : percent(step.appCpu),
    appCores: step.appCpu === null ? null : oneDecimal(step.appCpu * cores),
    rssMB: Math.round(step.rssBytes / MB),
    heapMB: Math.round(step.heapUsedBytes / MB),
    heapLimitMB: Math.round(step.heapLimitBytes / MB),
    runnerBound: step.runnerBound,
    breach: step.breach,
  };
}

export function ceilingHostView(sample: RunnerHostSample): CeilingHostView {
  return {
    cpu: percent(sample.cpu),
    loadPerCore: Math.round((sample.load1 / sample.cores) * 100) / 100,
    memAvailable: percent(sample.memAvailableBytes / sample.memTotalBytes),
    runnerCpu: percent(sample.runnerCpu),
    appCpu: sample.appCpu === null ? null : percent(sample.appCpu),
    heap: percent(sample.heapUsedBytes / sample.heapLimitBytes),
  };
}
