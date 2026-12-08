import { CEILING_STATUS, CEILING_STOP } from "#app/contracts/panel.js";

import type { CeilingReading } from "#app/mock/interfaces/mockTypes.js";
import type {
  RunnerCeilingReport,
  RunnerCeilingStep,
  RunnerHostSample,
} from "#app/runner/interfaces/runnerApiTypes.js";

const GB = 1024 ** 3;
const MB = 1024 ** 2;
/** The simulated machine: 8 cores, 16 GB. */
const CORES = 8;
const MEM_TOTAL = 16 * GB;
/** The server saturates around 8,000 bots: CPU crosses 85 % a little past it. */
const SATURATION_BOTS = 8_000;
const CPU_LIMIT = 0.85;

/**
 * A ceiling test in mock mode (PFA-310), computed from the time alone: the same curve at every take
 * of a film. Each step's figures follow the bots; the step where the CPU crosses 85 % ends the test,
 * as the runner's instant guard would.
 */
export function simulateCeiling({ run, now }: CeilingReading): RunnerCeilingReport {
  const { settings } = run;
  const stepMs = settings.stepSec * 1000;
  const until = run.abortedAt ?? now;
  const steps: RunnerCeilingStep[] = [];
  let bots = Math.min(settings.startBots > 0 ? settings.startBots : settings.stepBots, settings.maxBots);
  for (let index = 0; ; index++) {
    const startedAt = run.startedAt + index * stepMs;
    const endedAt = startedAt + stepMs;
    const step = stepAt({ index, bots, startedAt, endedAt });
    // The CPU guard trips mid-step, a third of the way in.
    if (step.cpu > CPU_LIMIT && until >= startedAt + stepMs / 3) {
      steps.push({ ...step, endedAt: iso(startedAt + stepMs / 3), breach: CEILING_STOP.cpu });
      return report({ reading: { run, now }, steps, end: { at: startedAt + stepMs / 3, reason: CEILING_STOP.cpu } });
    }
    if (until < endedAt) {
      if (run.abortedAt !== null) {
        return report({ reading: { run, now }, steps, end: { at: run.abortedAt, reason: CEILING_STOP.aborted } });
      }
      return report({
        reading: { run, now },
        steps,
        current: { index, bots, endsAt: iso(endedAt), host: hostAt(bots, now) },
      });
    }
    steps.push(step);
    if (bots >= settings.maxBots) {
      return report({ reading: { run, now }, steps, end: { at: endedAt, reason: CEILING_STOP.reachedMax } });
    }
    bots = Math.min(bots + settings.stepBots, settings.maxBots);
  }
}

interface StepSpan {
  index: number;
  bots: number;
  startedAt: number;
  endedAt: number;
}

interface ReportParts {
  reading: CeilingReading;
  steps: RunnerCeilingStep[];
  end?: { at: number; reason: string };
  current?: RunnerCeilingReport["current"];
}

function report({ reading, steps, end, current }: ReportParts): RunnerCeilingReport {
  const clean = steps.filter((step) => step.breach === null);
  return {
    status: end ? CEILING_STATUS.finished : CEILING_STATUS.running,
    settings: reading.run.settings,
    startedAt: iso(reading.run.startedAt),
    endedAt: end ? iso(end.at) : null,
    stopReason: end?.reason ?? null,
    stopDetail: end ? (DETAIL[end.reason] ?? null) : null,
    ceilingBots: clean.at(-1)?.bots ?? null,
    baselineP95: steps[0]?.p95 ?? null,
    cores: CORES,
    memTotalBytes: MEM_TOTAL,
    steps,
    current: current ?? null,
  };
}

const DETAIL: Record<string, string> = {
  [CEILING_STOP.cpu]: "host CPU above 85% for 10 readings",
  [CEILING_STOP.aborted]: "stopped from the panel",
  [CEILING_STOP.reachedMax]: "every step ran clean up to the maximum",
};

function stepAt({ index, bots, startedAt, endedAt }: StepSpan): RunnerCeilingStep {
  const host = hostAt(bots, endedAt);
  const load = bots / SATURATION_BOTS;
  return {
    index,
    bots,
    startedAt: iso(startedAt),
    endedAt: iso(endedAt),
    live: bots,
    rps: Math.round(Math.min(bots, SATURATION_BOTS) * 0.05 * 10) / 10,
    p50: Math.round(35 + 40 * load ** 3),
    p95: Math.round(110 + 260 * load ** 3),
    errorRate: load > 0.95 ? 0.004 : 0.001,
    cpu: host.cpu,
    cpuPeak: Math.min(1, host.cpu + 0.06),
    loadPerCore: host.load1 / CORES,
    memAvailable: host.memAvailableBytes / MEM_TOTAL,
    runnerCpu: host.runnerCpu,
    appCpu: host.appCpu,
    rssBytes: host.rssBytes,
    heapUsedBytes: host.heapUsedBytes,
    heapLimitBytes: host.heapLimitBytes,
    runnerBound: false,
    breach: null,
  };
}

function hostAt(bots: number, at: number): RunnerHostSample {
  const load = bots / SATURATION_BOTS;
  const app = Math.min(0.92, 0.12 + 0.68 * load);
  const runner = 0.02 + 0.04 * load;
  return {
    at,
    cores: CORES,
    cpu: Math.min(1, app + runner),
    load1: CORES * (0.2 + 0.9 * load),
    memTotalBytes: MEM_TOTAL,
    memAvailableBytes: MEM_TOTAL * Math.max(0.12, 0.7 - 0.3 * load),
    runnerCpu: runner,
    appCpu: app,
    rssBytes: (600 + bots * 0.4) * MB,
    heapUsedBytes: (300 + bots * 0.3) * MB,
    heapLimitBytes: 8 * GB,
  };
}

function iso(ms: number): string {
  return new Date(ms).toISOString();
}
