import { describe, expect, it } from "vitest";
import { CEILING_STATUS, CEILING_STOP } from "#app/contracts/panel.js";
import { ceilingView } from "#app/panel/ceiling-view.js";

import type { RunnerCeilingReport } from "#app/runner/interfaces/runnerApiTypes.js";

const GB = 1024 ** 3;
const MB = 1024 ** 2;

const report: RunnerCeilingReport = {
  status: CEILING_STATUS.finished,
  settings: { startBots: 2000, maxBots: 10_000, stepBots: 500, stepSec: 60 },
  startedAt: "2026-12-08T18:00:00.000Z",
  endedAt: "2026-12-08T18:05:20.000Z",
  stopReason: CEILING_STOP.cpu,
  stopDetail: "host CPU above 85% for 10 readings",
  ceilingBots: 2500,
  baselineP95: 118.6,
  cores: 8,
  memTotalBytes: 15.6 * GB,
  steps: [
    {
      index: 0,
      bots: 2000,
      startedAt: "2026-12-08T18:00:00.000Z",
      endedAt: "2026-12-08T18:01:00.000Z",
      live: 2000,
      rps: 98.44,
      p50: 40.2,
      p95: 118.6,
      errorRate: 0.0012,
      cpu: 0.4123,
      cpuPeak: 0.5,
      loadPerCore: 0.456,
      memAvailable: 0.62,
      runnerCpu: 0.031,
      appCpu: null,
      rssBytes: 900 * MB,
      heapUsedBytes: 512 * MB,
      heapLimitBytes: 8 * GB,
      runnerBound: false,
      breach: null,
    },
  ],
  current: null,
};

describe("ceilingView", () => {
  it("turns shares into percents and bytes into MB / GB, and keeps the verdict", () => {
    const view = ceilingView(report);
    expect(view).toMatchObject({
      stopReason: CEILING_STOP.cpu,
      ceilingBots: 2500,
      baselineP95: 119,
      memTotalGB: 15.6,
      current: null,
    });
    expect(view.steps[0]).toMatchObject({
      rps: 98.4,
      p95: 119,
      errorRate: 0.1,
      cpu: 41.2,
      loadPerCore: 0.46,
      memAvailable: 62,
      runnerCpu: 3.1,
      appCpu: null,
      rssMB: 900,
      heapMB: 512,
      heapLimitMB: 8192,
    });
  });

  it("reads the step in progress and the machine as last sampled", () => {
    const running = ceilingView({
      ...report,
      status: CEILING_STATUS.running,
      current: {
        index: 1,
        bots: 2500,
        endsAt: "2026-12-08T18:02:00.000Z",
        host: {
          at: 0,
          cores: 8,
          cpu: 0.7,
          load1: 6,
          memTotalBytes: 16 * GB,
          memAvailableBytes: 8 * GB,
          runnerCpu: 0.05,
          appCpu: 0.6,
          rssBytes: GB,
          heapUsedBytes: 2 * GB,
          heapLimitBytes: 8 * GB,
        },
      },
    });
    expect(running.current?.host).toEqual({
      cpu: 70,
      loadPerCore: 0.75,
      memAvailable: 50,
      runnerCpu: 5,
      appCpu: 60,
      heap: 25,
    });
  });

  it("says when the app, not the host, was the limit (PFA-312)", () => {
    const [step] = report.steps;
    const view = ceilingView({
      ...report,
      stopReason: CEILING_STOP.latency,
      steps: [{ ...step, cpu: 0.27, appCpu: 0.136 }],
    });
    expect(view.steps[0].appCores).toBe(1.1);
    expect(view.appBound).toEqual({ appCores: 1.1, hostCpu: 27 });
  });

  it("blames nothing on the app when the host was busy or stopped the test", () => {
    const [step] = report.steps;
    const busy = ceilingView({
      ...report,
      stopReason: CEILING_STOP.latency,
      steps: [{ ...step, cpu: 0.8, appCpu: 0.5 }],
    });
    const host = ceilingView({
      ...report,
      stopReason: CEILING_STOP.cpu,
      steps: [{ ...step, cpu: 0.27, appCpu: 0.136 }],
    });
    expect(busy.appBound).toBeNull();
    expect(host.appBound).toBeNull();
  });
});
