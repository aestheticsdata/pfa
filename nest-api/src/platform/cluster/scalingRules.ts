import { SCALE_DECISION, SCALING } from "@cluster/clusterConstants";
import type { ScaleDecision, ScaleInput } from "@cluster/interfaces/clusterTypes";

/**
 * Whether the API needs one more worker, one fewer, or neither (PFA-312). Pure: the primary feeds
 * it the mean event-loop utilisation of its workers, one value per sample.
 *
 * - Up when the mean has stayed above `upUtilization` for `upSamples` samples.
 * - Down when, for `downSamples` samples, the remaining workers could have carried the whole load
 *   and stayed under `downUtilization` (mean × n / (n − 1)).
 * - Nothing during `cooldownMs` after a change: the new count has not shown in the samples yet.
 */
export function decideScale(input: ScaleInput): ScaleDecision {
  if (input.sinceChangeMs < SCALING.cooldownMs) return SCALE_DECISION.hold;

  const recent = (count: number) => (input.history.length >= count ? input.history.slice(-count) : null);

  const forUp = recent(SCALING.upSamples);
  if (input.workers < input.maxWorkers && forUp?.every((mean) => mean > SCALING.upUtilization)) {
    return SCALE_DECISION.up;
  }

  const forDown = recent(SCALING.downSamples);
  if (input.workers > 1 && forDown) {
    const share = input.workers / (input.workers - 1);
    if (forDown.every((mean) => mean * share < SCALING.downUtilization)) return SCALE_DECISION.down;
  }

  return SCALE_DECISION.hold;
}

/** The worker count `PFA_API_MAX_WORKERS` asks for: a whole number ≥ 1, else 1 (no cluster). */
export function parseMaxWorkers(raw: string | undefined): number {
  const value = Number(raw);
  return Number.isInteger(value) && value >= 1 ? value : 1;
}
