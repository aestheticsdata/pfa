import type { CeilingHostView, CeilingStepView, CeilingView } from "#app/contracts/interfaces/panelTypes.js";
import type {
  RunnerCeilingReport,
  RunnerCeilingStep,
  RunnerHostSample,
} from "#app/runner/interfaces/runnerApiTypes.js";

const MB = 1024 ** 2;
const GB = 1024 ** 3;

const percent = (share: number): number => Math.round(share * 1000) / 10;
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
    steps: report.steps.map(ceilingStepView),
    current: report.current && {
      index: report.current.index,
      bots: report.current.bots,
      endsAt: report.current.endsAt,
      host: report.current.host && ceilingHostView(report.current.host),
    },
  };
}

export function ceilingStepView(step: RunnerCeilingStep): CeilingStepView {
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
