import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LOAD_PACE } from "@core/constants/bot";
import { CEILING_SAMPLE_MS, CEILING_STATUS, CEILING_STOP } from "@core/constants/ceiling";
import { CeilingTest, ceilingSettingsError } from "@core/engine/ceilingTest";
import { CeilingRefusedError } from "@core/engine/errors";
import { DiskGuard } from "@core/limits/diskGuard";
import { fakeRunner } from "@core/testing/fakeRunner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { CeilingLimits, CeilingReport, CeilingSettings, HostSample } from "@core/interfaces/ceilingTypes";
import type { PersistedRunnerState } from "@core/interfaces/runnerTypes";

const GB = 1024 ** 3;
const LIMITS: CeilingLimits = { maxBots: 40, maxRps: 500, maxVisits: 200 };
const SETTINGS: CeilingSettings = { startBots: 10, maxBots: 30, stepBots: 50, stepSec: 30 };

function healthy(overrides: Partial<HostSample> = {}): HostSample {
  return {
    at: Date.now(),
    cores: 8,
    cpu: 0.3,
    load1: 1,
    memTotalBytes: 16 * GB,
    memAvailableBytes: 10 * GB,
    runnerCpu: 0.02,
    appCpu: 0.2,
    rssBytes: GB,
    heapUsedBytes: GB,
    heapLimitBytes: 4 * GB,
    ...overrides,
  };
}

/** A probe whose next readings the test sets; healthy by default. */
function fakeProbe() {
  const probe = { next: healthy() as HostSample | Error };
  return {
    probe,
    sample: async () => {
      if (probe.next instanceof Error) throw probe.next;
      return { ...probe.next, at: Date.now() };
    },
  };
}

async function setup(options: { initialReport?: CeilingReport | null; initialState?: PersistedRunnerState } = {}) {
  const saved: PersistedRunnerState[] = [];
  const reports: CeilingReport[] = [];
  const runner = await fakeRunner({
    loadBots: 60,
    maxBots: 20,
    ceiling: LIMITS,
    saved,
    initialState: options.initialState,
    secretsPath: join(await mkdtemp(join(tmpdir(), "ceiling-")), "secrets.json"),
  });
  const { probe, sample } = fakeProbe();
  const test = new CeilingTest({
    runner,
    probe: { sample },
    limits: LIMITS,
    initialReport: options.initialReport ?? null,
    saveReport: async (report) => {
      reports.push(structuredClone(report));
    },
  });
  return { runner, test, probe, saved, reports };
}

/** One step is 30 s: past it, plus a reading to notice. */
const STEP_MS = 30_000 + CEILING_SAMPLE_MS;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("ceiling settings", () => {
  it("accepts a test within the runner's caps", () => {
    expect(ceilingSettingsError(SETTINGS, LIMITS)).toBeNull();
  });

  it("refuses steps outside the bounds, a maximum above the cap or under the start", () => {
    expect(ceilingSettingsError({ ...SETTINGS, stepBots: 10 }, LIMITS)).toMatch(/stepBots/);
    expect(ceilingSettingsError({ ...SETTINGS, stepSec: 5 }, LIMITS)).toMatch(/stepSec/);
    expect(ceilingSettingsError({ ...SETTINGS, maxBots: 41 }, LIMITS)).toMatch(/ceiling cap/);
    expect(ceilingSettingsError({ ...SETTINGS, maxBots: 10 }, LIMITS)).toMatch(/above "startBots"/);
    expect(ceilingSettingsError({ ...SETTINGS, startBots: 1.5 }, LIMITS)).toMatch(/whole/);
  });
});

describe("a ceiling test", () => {
  it("refuses to start without host metrics, or on a low disk", async () => {
    const { test, probe } = await setup();
    probe.next = new Error("ENOENT /proc/stat");
    await expect(test.start(SETTINGS)).rejects.toBeInstanceOf(CeilingRefusedError);

    const { runner } = await setup();
    const disk = new DiskGuard({ minFreeBytes: 10 * GB, readFreeBytes: async () => GB });
    const onLowDisk = new CeilingTest({
      runner,
      probe: { sample: async () => healthy() },
      limits: LIMITS,
      disk,
      initialReport: null,
      saveReport: async () => {},
    });
    await expect(onLowDisk.start(SETTINGS)).rejects.toMatchObject({ status: 409 });
    expect(runner.status().loadEnabled).toBe(false);
  });

  it("climbs a step at a time past the everyday cap, then puts the runner back as it was", async () => {
    const { runner, test } = await setup();
    await runner.setTarget(5);
    await runner.setRamp({ step: 3, everySec: 45 });
    expect(runner.status().totalLoad).toBe(20);

    await test.start(SETTINGS);
    // The first step is the operator's start.
    expect(runner.status()).toMatchObject({
      ceilingActive: true,
      loadEnabled: true,
      loadPace: LOAD_PACE.burst,
      target: 10,
      spawned: 10,
      maxActiveVisits: 200,
    });
    // The pool shows past the everyday cap while the test can bring those bots up.
    expect(runner.status().totalLoad).toBe(40);

    await vi.advanceTimersByTimeAsync(STEP_MS);
    // One step more, capped at the maximum: past the everyday cap of 20.
    expect(runner.status()).toMatchObject({ target: 30, spawned: 30 });
    expect(test.snapshot()?.steps.map((step) => step.bots)).toEqual([10]);

    await vi.advanceTimersByTimeAsync(STEP_MS);
    const report = test.snapshot();
    expect(report).toMatchObject({
      status: CEILING_STATUS.finished,
      stopReason: CEILING_STOP.reachedMax,
      ceilingBots: 30,
    });
    expect(report?.steps.map((step) => step.bots)).toEqual([10, 30]);
    expect(runner.status()).toMatchObject({
      ceilingActive: false,
      loadEnabled: false,
      loadPace: LOAD_PACE.daily,
      target: 5,
      ramp: { step: 3, everySec: 45 },
      maxActiveVisits: 50,
      totalLoad: 20,
    });
  });

  it("goes step by step and keeps the last clean one as the ceiling when the host saturates", async () => {
    const { runner, test, probe } = await setup();
    await test.start({ startBots: 0, maxBots: 40, stepBots: 50, stepSec: 30 });
    // The first step is one step's worth, capped at the maximum.
    expect(runner.status().target).toBe(40);

    probe.next = healthy({ cpu: 0.95 });
    await vi.advanceTimersByTimeAsync(10 * CEILING_SAMPLE_MS);
    expect(test.snapshot()).toMatchObject({
      status: CEILING_STATUS.finished,
      stopReason: CEILING_STOP.cpu,
      ceilingBots: null,
    });
    expect(runner.status().loadEnabled).toBe(false);
  });

  it("stops at once when the machine runs out of memory mid-step", async () => {
    const { runner, test, probe } = await setup();
    await test.start(SETTINGS);
    probe.next = healthy({ memAvailableBytes: GB });
    await vi.advanceTimersByTimeAsync(CEILING_SAMPLE_MS);
    expect(test.snapshot()?.stopReason).toBe(CEILING_STOP.memory);
    expect(runner.status().ceilingActive).toBe(false);
  });

  it("can be aborted, and refuses a second test while one runs", async () => {
    const { runner, test, reports } = await setup();
    await test.start(SETTINGS);
    await expect(test.start(SETTINGS)).rejects.toMatchObject({ status: 409 });
    await test.abort();
    expect(test.snapshot()?.stopReason).toBe(CEILING_STOP.aborted);
    expect(runner.status().loadEnabled).toBe(false);
    expect(reports.at(-1)?.status).toBe(CEILING_STATUS.finished);
  });

  it("closes a report a dead process left running, and the runner restores what that test replaced", async () => {
    const running = { status: CEILING_STATUS.running, steps: [], current: null } as unknown as CeilingReport;
    const { runner, test } = await setup({
      initialReport: running,
      initialState: {
        disabledBots: [],
        disabledActions: [],
        loadEnabled: true,
        loadPace: LOAD_PACE.burst,
        target: 40,
        ramp: { step: 40, everySec: 1 },
        ceilingRestore: { target: 7, loadPace: LOAD_PACE.daily, loadEnabled: true, ramp: { step: 2, everySec: 60 } },
      },
    });
    expect(test.snapshot()).toMatchObject({ status: CEILING_STATUS.finished, stopReason: CEILING_STOP.aborted });
    expect(runner.status()).toMatchObject({
      loadEnabled: false,
      loadPace: LOAD_PACE.daily,
      target: 7,
      ramp: { step: 2, everySec: 60 },
      ceilingActive: false,
    });
  });
});
