import { describe, expect, it } from "vitest";
import { CEILING_STATUS, CEILING_STOP } from "#app/contracts/panel.js";
import { simulateCeiling } from "#app/mock/simulated-ceiling.js";

const settings = { startBots: 2000, maxBots: 15_000, stepBots: 2000, stepSec: 60 };
const start = Date.parse("2026-12-08T18:00:00.000Z");

describe("the simulated ceiling test", () => {
  it("climbs a step per minute while it runs", () => {
    const report = simulateCeiling({ run: { settings, startedAt: start, abortedAt: null }, now: start + 150_000 });
    expect(report.status).toBe(CEILING_STATUS.running);
    expect(report.steps.map((step) => step.bots)).toEqual([2000, 4000]);
    expect(report.current?.bots).toBe(6000);
    expect(report.ceilingBots).toBe(4000);
  });

  it("stops on CPU past the saturation, the last clean step as the ceiling", () => {
    const report = simulateCeiling({ run: { settings, startedAt: start, abortedAt: null }, now: start + 3_600_000 });
    expect(report.status).toBe(CEILING_STATUS.finished);
    expect(report.stopReason).toBe(CEILING_STOP.cpu);
    expect(report.steps.at(-1)?.breach).toBe(CEILING_STOP.cpu);
    expect(report.ceilingBots).toBe(report.steps.at(-2)?.bots);
  });

  it("ends where it was stopped", () => {
    const report = simulateCeiling({
      run: { settings, startedAt: start, abortedAt: start + 90_000 },
      now: start + 3_600_000,
    });
    expect(report.stopReason).toBe(CEILING_STOP.aborted);
    expect(report.steps.map((step) => step.bots)).toEqual([2000]);
  });
});
