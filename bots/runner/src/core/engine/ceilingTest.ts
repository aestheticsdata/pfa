import {
  CEILING_BOUNDS,
  CEILING_SAMPLE_MS,
  CEILING_STATUS,
  CEILING_STOP,
  CEILING_THRESHOLDS,
} from "@core/constants/ceiling";
import { forecastBreach, instantBreach, stepBreach, summarizeStep } from "@core/engine/ceilingRules";
import { CeilingRefusedError } from "@core/engine/errors";
import { logger } from "@core/log/logger";

import type {
  Breach,
  CeilingLimits,
  CeilingReport,
  CeilingSettings,
  CeilingStepStart,
  CeilingTestDeps,
  HostSample,
} from "@core/interfaces/ceilingTypes";

/** A step's measures cover its end only, past the warm-up: at most this long, and never past the runner's live window. */
const MEASURE_MAX_MS = 60_000;

/** What is wrong with the settings, or `null` when the runner can run them. */
export function ceilingSettingsError(settings: CeilingSettings, limits: CeilingLimits): string | null {
  const { startBots, maxBots, stepBots, stepSec } = settings;
  const whole = [startBots, maxBots, stepBots, stepSec].every((value) => Number.isInteger(value) && value >= 0);
  if (!whole) return "every setting must be a whole number";
  if (stepBots < CEILING_BOUNDS.stepBotsMin || stepBots > CEILING_BOUNDS.stepBotsMax) {
    return `"stepBots" must be ${CEILING_BOUNDS.stepBotsMin} to ${CEILING_BOUNDS.stepBotsMax}`;
  }
  if (stepSec < CEILING_BOUNDS.stepSecMin || stepSec > CEILING_BOUNDS.stepSecMax) {
    return `"stepSec" must be ${CEILING_BOUNDS.stepSecMin} to ${CEILING_BOUNDS.stepSecMax}`;
  }
  if (maxBots > limits.maxBots) return `"maxBots" is above the runner's ceiling cap of ${limits.maxBots}`;
  if (maxBots <= startBots) return `"maxBots" must be above "startBots"`;
  return null;
}

/**
 * "Find ceiling" (PFA-310): from the operator's start, the load bots climb one step at a time until
 * the server saturates or the maximum is reached. The machine is read every 2 s — a breach mid-step
 * stops the test at once; at the end of each step, its measures are judged and the next step is
 * forecast. Whatever ends it, the runner's everyday settings come back and the load bots stop.
 * One test at a time; the last report is kept on disk.
 */
export class CeilingTest<TPersona = unknown> {
  private report: CeilingReport | null;
  private timer: NodeJS.Timeout | undefined;
  /** The readings of the step in progress, and the last few for the sustained CPU and load checks. */
  private stepSamples: HostSample[] = [];
  private recent: HostSample[] = [];
  private stepStartedAt = 0;
  private sampling = false;

  constructor(private readonly deps: CeilingTestDeps<TPersona>) {
    this.report = deps.initialReport;
    // A report still "running" was written by a process that died mid-test: the runner has put its
    // settings back already (`Runner.recoverFromCeiling`).
    if (this.report?.status === CEILING_STATUS.running) {
      this.close({ reason: CEILING_STOP.aborted, detail: "the runner restarted mid-test" });
      void this.save();
    }
  }

  snapshot(): CeilingReport | null {
    return this.report;
  }

  isRunning(): boolean {
    return this.report?.status === CEILING_STATUS.running;
  }

  async start(settings: CeilingSettings): Promise<CeilingReport> {
    if (this.isRunning()) throw new CeilingRefusedError(409, "A ceiling test is already running");
    const invalid = ceilingSettingsError(settings, this.deps.limits);
    if (invalid) throw new CeilingRefusedError(400, invalid);
    if (this.deps.disk && (await this.deps.disk.check())) {
      throw new CeilingRefusedError(409, "The disk is nearly full: no ceiling test until it has room");
    }
    let first: HostSample;
    try {
      // Also primes the CPU counters, so the first reading of the step has a delta.
      first = await this.deps.probe.sample();
    } catch (error) {
      throw new CeilingRefusedError(409, `No host metrics on this machine, so no ceiling test: ${String(error)}`);
    }

    const now = this.now();
    // The operator's number first — the target a preset set, say 2,000; from nothing, one step's worth.
    const bots = Math.min(settings.startBots > 0 ? settings.startBots : settings.stepBots, settings.maxBots);
    this.report = {
      status: CEILING_STATUS.running,
      settings,
      startedAt: new Date(now).toISOString(),
      endedAt: null,
      stopReason: null,
      stopDetail: null,
      ceilingBots: null,
      baselineP95: null,
      cores: first.cores,
      memTotalBytes: first.memTotalBytes,
      steps: [],
      current: null,
    };
    this.recent = [];
    await this.deps.runner.enterCeiling(this.deps.limits);
    await this.beginStep({ index: 0, bots });
    this.timer = setInterval(() => void this.tick(), CEILING_SAMPLE_MS);
    logger.info("ceiling test started", { app: this.deps.runner.status().app, ...settings });
    return this.report;
  }

  async abort(): Promise<CeilingReport | null> {
    if (this.isRunning()) await this.finish({ reason: CEILING_STOP.aborted, detail: "stopped from the panel" });
    return this.report;
  }

  /** One reading: the instant guards, then the end of the step once it is due. Never two at once. */
  async tick(): Promise<void> {
    if (this.sampling || !this.isRunning()) return;
    this.sampling = true;
    try {
      let sample: HostSample;
      try {
        sample = await this.deps.probe.sample();
      } catch (error) {
        await this.finish({ reason: CEILING_STOP.hostUnavailable, detail: `host not read: ${String(error)}` });
        return;
      }
      this.recent = [...this.recent, sample].slice(-CEILING_THRESHOLDS.sustainSamples);
      const now = this.now();
      if (now >= this.stepStartedAt + this.warmupMs()) this.stepSamples.push(sample);
      if (this.report?.current) this.report.current.host = sample;

      const breach = instantBreach({ samples: this.recent, diskLow: this.deps.disk?.isLow() ?? false });
      if (breach) {
        await this.finish(breach);
        return;
      }
      if (now >= this.stepStartedAt + this.stepMs()) await this.endStep();
    } finally {
      this.sampling = false;
    }
  }

  private async endStep(): Promise<void> {
    const report = this.report;
    if (!report?.current) return;
    const { settings } = report;
    const row = summarizeStep({
      index: report.current.index,
      bots: report.current.bots,
      startedAt: this.stepStartedAt,
      endedAt: this.now(),
      samples: this.stepSamples,
      load: this.deps.runner.loadWindow(this.measureMs()),
    });
    if (row.index === 0 && row.p95 > 0) report.baselineP95 = row.p95;

    const breach = stepBreach({ step: row, baselineP95: report.baselineP95, previous: report.steps });
    if (breach) {
      report.steps.push({ ...row, breach: breach.reason });
      await this.finish(breach);
      return;
    }
    report.steps.push(row);
    report.ceilingBots = row.bots;
    if (row.bots >= settings.maxBots) {
      await this.finish({ reason: CEILING_STOP.reachedMax, detail: `every step ran clean up to ${row.bots} bots` });
      return;
    }
    const nextBots = Math.min(row.bots + settings.stepBots, settings.maxBots);
    const first = report.steps[0] ?? row;
    const forecast = forecastBreach({ first, last: row, nextBots, memTotalBytes: report.memTotalBytes });
    if (forecast) {
      await this.finish(forecast);
      return;
    }
    await this.beginStep({ index: row.index + 1, bots: nextBots });
  }

  private async beginStep(step: CeilingStepStart): Promise<void> {
    this.stepStartedAt = this.now();
    this.stepSamples = [];
    if (this.report) {
      this.report.current = {
        ...step,
        endsAt: new Date(this.stepStartedAt + this.stepMs()).toISOString(),
        host: this.recent.at(-1) ?? null,
      };
    }
    await this.deps.runner.setCeilingTarget(step.bots);
    await this.save();
  }

  private async finish(breach: Breach): Promise<void> {
    clearInterval(this.timer);
    this.timer = undefined;
    this.close(breach);
    try {
      await this.deps.runner.leaveCeiling();
    } finally {
      await this.save();
    }
    const log = breach.reason === CEILING_STOP.reachedMax || breach.reason === CEILING_STOP.aborted ? "info" : "warn";
    logger[log]("ceiling test ended", {
      app: this.deps.runner.status().app,
      reason: breach.reason,
      detail: breach.detail,
      ceilingBots: this.report?.ceilingBots ?? null,
    });
  }

  private close(breach: Breach): void {
    if (!this.report) return;
    this.report = {
      ...this.report,
      status: CEILING_STATUS.finished,
      endedAt: new Date(this.now()).toISOString(),
      stopReason: breach.reason,
      stopDetail: breach.detail,
      current: null,
    };
  }

  private async save(): Promise<void> {
    if (!this.report) return;
    await this.deps.saveReport(this.report).catch((error: unknown) => {
      logger.warn("ceiling report not saved", { error: String(error) });
    });
  }

  private stepMs(): number {
    return (this.report?.settings.stepSec ?? 0) * 1000;
  }

  /** The end of the step, measured: half of it, at most a minute. */
  private measureMs(): number {
    return Math.min(this.stepMs() / 2, MEASURE_MAX_MS);
  }

  private warmupMs(): number {
    return this.stepMs() - this.measureMs();
  }

  private now(): number {
    return (this.deps.clock ?? Date.now)();
  }
}
