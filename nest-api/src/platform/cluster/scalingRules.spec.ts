import { SCALE_DECISION, SCALING } from "@cluster/clusterConstants";
import { decideScale, parseMaxWorkers } from "@cluster/scalingRules";

/** PFA-312 — the API adds a worker under load and drops it once quiet. */
describe("decideScale", () => {
  const settled = SCALING.cooldownMs;
  const busy = Array.from({ length: SCALING.upSamples }, () => 0.9);
  const quiet = Array.from({ length: SCALING.downSamples }, () => 0.1);

  it("adds a worker when the loop stays saturated", () => {
    expect(decideScale({ workers: 1, maxWorkers: 4, history: busy, sinceChangeMs: settled })).toBe(SCALE_DECISION.up);
  });

  it("does not add one for a single busy sample", () => {
    const history = [0.2, 0.2, 0.95];
    expect(decideScale({ workers: 1, maxWorkers: 4, history, sinceChangeMs: settled })).toBe(SCALE_DECISION.hold);
  });

  it("never goes past the max", () => {
    expect(decideScale({ workers: 4, maxWorkers: 4, history: busy, sinceChangeMs: settled })).toBe(SCALE_DECISION.hold);
  });

  it("waits for the cooldown after a change", () => {
    const sinceChangeMs = SCALING.cooldownMs - 1;
    expect(decideScale({ workers: 1, maxWorkers: 4, history: busy, sinceChangeMs })).toBe(SCALE_DECISION.hold);
  });

  it("removes a worker once the others could carry the load", () => {
    expect(decideScale({ workers: 3, maxWorkers: 4, history: quiet, sinceChangeMs: settled })).toBe(
      SCALE_DECISION.down,
    );
  });

  it("keeps two workers that would saturate as one", () => {
    // 0.3 each on two workers = 0.6 on one: above the down threshold.
    const history = Array.from({ length: SCALING.downSamples }, () => 0.3);
    expect(decideScale({ workers: 2, maxWorkers: 4, history, sinceChangeMs: settled })).toBe(SCALE_DECISION.hold);
  });

  it("never goes below one worker", () => {
    expect(decideScale({ workers: 1, maxWorkers: 4, history: quiet, sinceChangeMs: settled })).toBe(
      SCALE_DECISION.hold,
    );
  });

  it("needs a full window of quiet samples before dropping one", () => {
    const history = quiet.slice(1);
    expect(decideScale({ workers: 2, maxWorkers: 4, history, sinceChangeMs: settled })).toBe(SCALE_DECISION.hold);
  });
});

describe("parseMaxWorkers", () => {
  it.each([
    [undefined, 1],
    ["", 1],
    ["0", 1],
    ["-2", 1],
    ["2.5", 1],
    ["abc", 1],
    ["1", 1],
    ["4", 4],
  ])("reads %p as %p", (raw, expected) => {
    expect(parseMaxWorkers(raw)).toBe(expected);
  });
});
