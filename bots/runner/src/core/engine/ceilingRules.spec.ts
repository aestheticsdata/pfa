import { CEILING_STOP } from "@core/constants/ceiling";
import { forecastBreach, instantBreach, stepBreach, summarizeStep, throughputGain } from "@core/engine/ceilingRules";
import { describe, expect, it } from "vitest";

import type { CeilingStep, HostSample, LoadWindow } from "@core/interfaces/ceilingTypes";

const GB = 1024 ** 3;

function sample(overrides: Partial<HostSample> = {}): HostSample {
  return {
    at: 0,
    cores: 8,
    cpu: 0.4,
    load1: 2,
    memTotalBytes: 16 * GB,
    memAvailableBytes: 10 * GB,
    runnerCpu: 0.05,
    appCpu: 0.3,
    rssBytes: GB,
    heapUsedBytes: GB,
    heapLimitBytes: 4 * GB,
    ...overrides,
  };
}

function step(overrides: Partial<CeilingStep> = {}): CeilingStep {
  return {
    index: 0,
    bots: 2000,
    startedAt: "2026-12-08T18:00:00.000Z",
    endedAt: "2026-12-08T18:01:00.000Z",
    live: 2000,
    rps: 100,
    p50: 40,
    p95: 120,
    errorRate: 0,
    cpu: 0.4,
    cpuPeak: 0.5,
    loadPerCore: 0.3,
    memAvailable: 0.6,
    runnerCpu: 0.05,
    appCpu: 0.3,
    rssBytes: GB,
    heapUsedBytes: GB,
    heapLimitBytes: 4 * GB,
    runnerBound: false,
    breach: null,
    ...overrides,
  };
}

const window: LoadWindow = {
  requests: 3000,
  rps: 100,
  p50: 40,
  p95: 120,
  actions: 970,
  errors: 30,
  throttled: false,
  live: 2000,
  activeVisits: 20,
  maxActiveVisits: 500,
};

describe("instant guards", () => {
  it("lets a healthy machine run", () => {
    expect(instantBreach({ samples: Array.from({ length: 12 }, () => sample()), diskLow: false })).toBeNull();
  });

  it("stops on a low disk first", () => {
    expect(instantBreach({ samples: [sample()], diskLow: true })?.reason).toBe(CEILING_STOP.disk);
  });

  it("stops when the host's available memory drops under its share, whatever its size", () => {
    const small = sample({ memTotalBytes: 4 * GB, memAvailableBytes: 0.3 * GB });
    const large = sample({ memTotalBytes: 128 * GB, memAvailableBytes: 12 * GB });
    expect(instantBreach({ samples: [small], diskLow: false })?.reason).toBe(CEILING_STOP.memory);
    expect(instantBreach({ samples: [large], diskLow: false })?.reason).toBe(CEILING_STOP.memory);
  });

  it("stops when the runner's heap nears its own limit", () => {
    const full = sample({ heapUsedBytes: 3.6 * GB, heapLimitBytes: 4 * GB });
    expect(instantBreach({ samples: [full], diskLow: false })?.reason).toBe(CEILING_STOP.runnerHeap);
  });

  it("only stops on CPU once it has held for the whole run of readings", () => {
    const busy = Array.from({ length: 9 }, () => sample({ cpu: 0.95 }));
    expect(instantBreach({ samples: busy, diskLow: false })).toBeNull();
    expect(instantBreach({ samples: [...busy, sample({ cpu: 0.95 })], diskLow: false })?.reason).toBe(CEILING_STOP.cpu);
    expect(instantBreach({ samples: [...busy, sample({ cpu: 0.5 })], diskLow: false })).toBeNull();
  });

  it("judges load per core, so the same load is fine on more cores", () => {
    const loaded = (cores: number) => Array.from({ length: 10 }, () => sample({ load1: 12, cores }));
    expect(instantBreach({ samples: loaded(4), diskLow: false })?.reason).toBe(CEILING_STOP.load);
    expect(instantBreach({ samples: loaded(16), diskLow: false })).toBeNull();
  });
});

describe("a step's summary", () => {
  it("averages the host readings and takes the server's side from the runner's window", () => {
    const row = summarizeStep({
      index: 2,
      bots: 3000,
      startedAt: 0,
      endedAt: 60_000,
      samples: [sample({ cpu: 0.4, appCpu: null }), sample({ cpu: 0.6, appCpu: 0.4, memAvailableBytes: 8 * GB })],
      load: window,
    });
    expect(row.cpu).toBeCloseTo(0.5);
    expect(row.cpuPeak).toBe(0.6);
    expect(row.appCpu).toBeCloseTo(0.4);
    expect(row.memAvailable).toBe(0.5);
    expect(row.errorRate).toBeCloseTo(0.03);
    expect(row.loadPerCore).toBe(0.25);
    expect(row.runnerBound).toBe(false);
  });

  it("marks a step where the runner was its own bottleneck", () => {
    const capped = summarizeStep({
      index: 0,
      bots: 1,
      startedAt: 0,
      endedAt: 1,
      samples: [],
      load: { ...window, activeVisits: 500 },
    });
    expect(capped.runnerBound).toBe(true);
  });
});

describe("step checks", () => {
  it("stops on errors above the panel's threshold", () => {
    expect(stepBreach({ step: step({ errorRate: 0.05 }), baselineP95: 120, previous: [] })?.reason).toBe(
      CEILING_STOP.errors,
    );
  });

  it("stops when p95 passes three times the first step's", () => {
    expect(stepBreach({ step: step({ p95: 300 }), baselineP95: 120, previous: [] })).toBeNull();
    expect(stepBreach({ step: step({ p95: 400 }), baselineP95: 120, previous: [] })?.reason).toBe(CEILING_STOP.latency);
  });

  it("stops on a plateau held over two steps, not one", () => {
    const climbing = [step({ live: 2000, rps: 100 }), step({ live: 2500, rps: 125 })];
    const flatOnce = step({ live: 3000, rps: 127 });
    expect(stepBreach({ step: flatOnce, baselineP95: 120, previous: climbing })).toBeNull();
    const flatTwice = step({ live: 3500, rps: 128 });
    expect(stepBreach({ step: flatTwice, baselineP95: 120, previous: [...climbing, flatOnce] })?.reason).toBe(
      CEILING_STOP.plateau,
    );
  });

  it("calls a plateau the runner's own when it was capped", () => {
    const previous = [step({ live: 2000, rps: 100 }), step({ live: 2500, rps: 101 })];
    const capped = step({ live: 3000, rps: 101, runnerBound: true });
    expect(stepBreach({ step: capped, baselineP95: 120, previous })?.reason).toBe(CEILING_STOP.runnerBound);
  });

  it("measures throughput gain against the bots added", () => {
    expect(throughputGain(step({ live: 1000, rps: 50 }), step({ live: 2000, rps: 100 }))).toBe(1);
    expect(throughputGain(step({ live: 1000, rps: 50 }), step({ live: 2000, rps: 50 }))).toBe(0);
    expect(throughputGain(step({ live: 1000, rps: 0 }), step({ live: 2000, rps: 50 }))).toBeNull();
  });
});

describe("the forecast", () => {
  it("lets the next step go while there is room", () => {
    const first = step({ live: 2000, memAvailable: 0.7, heapUsedBytes: GB });
    const last = step({ live: 4000, memAvailable: 0.6, heapUsedBytes: 1.5 * GB });
    expect(forecastBreach({ first, last, nextBots: 5000, memTotalBytes: 16 * GB })).toBeNull();
  });

  it("refuses a step the runner's heap would not hold", () => {
    // 0.5 GB per 1,000 bots: 3,000 more would take the heap to 3 GB of 3.2.
    const first = step({ live: 2000, heapUsedBytes: GB, heapLimitBytes: 3.2 * GB });
    const last = step({ live: 3000, heapUsedBytes: 1.5 * GB, heapLimitBytes: 3.2 * GB });
    expect(forecastBreach({ first, last, nextBots: 6000, memTotalBytes: 16 * GB })?.reason).toBe(
      CEILING_STOP.runnerHeap,
    );
  });

  it("refuses a step the host's memory would not hold", () => {
    // 10 % of memory per 1,000 bots, 25 % left: 2,000 more would leave 5 %.
    const first = step({ live: 2000, memAvailable: 0.35 });
    const last = step({ live: 3000, memAvailable: 0.25 });
    expect(forecastBreach({ first, last, nextBots: 5000, memTotalBytes: 16 * GB })?.reason).toBe(
      CEILING_STOP.memoryForecast,
    );
  });

  it("has nothing to project before the bots have grown", () => {
    const only = step();
    expect(forecastBreach({ first: only, last: only, nextBots: 9000, memTotalBytes: 16 * GB })).toBeNull();
  });
});
