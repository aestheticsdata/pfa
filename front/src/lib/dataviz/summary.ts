// Text summaries of the charts (PFA-326): screen readers get one sentence in
// place of the drawing — what it shows, its key figures and where it is heading.
// Pure helpers: the numbers come from data the chart already holds, the copy from
// `@text` (chartSummary zone) and the formatting from `useFormat()`.

import { TREND_DIRECTION } from "@lib/dataviz/constants";

import type { ChartValue, SeriesStats, ShareBreakdown, SummaryFormat } from "@lib/dataviz/interfaces/chartSummaryTypes";
import type { TrendDirection } from "@lib/dataviz/interfaces/dataVizTypes";

/** A change smaller than this share of the larger end reads as stable. */
const FLAT_TOLERANCE = 0.05;

/** Pairs each value with its label ("March", "Mon"…), the shape every summary helper reads. */
export const labelValues = (values: number[], labels: string[]): ChartValue[] =>
  values.map((value, i) => ({ label: labels[i] ?? String(i + 1), value }));

/** Where a series is heading from its first to its last value: up, down or flat. */
export const trendOf = (first: number, last: number): TrendDirection => {
  const scale = Math.max(Math.abs(first), Math.abs(last));
  if (scale === 0 || Math.abs(last - first) / scale < FLAT_TOLERANCE) {
    return TREND_DIRECTION.flat;
  }
  return last > first ? TREND_DIRECTION.up : TREND_DIRECTION.down;
};

/** Total, average, extremes (first occurrence wins) and trend of a series; null when it is empty. */
export const seriesStats = (values: ChartValue[]): SeriesStats | null => {
  if (values.length === 0) {
    return null;
  }
  let peak = values[0];
  let low = values[0];
  let total = 0;
  for (const point of values) {
    total += point.value;
    if (point.value > peak.value) peak = point;
    if (point.value < low.value) low = point;
  }
  const first = values[0];
  const last = values[values.length - 1];
  return {
    total,
    average: total / values.length,
    peak,
    low,
    first,
    last,
    trend: trendOf(first.value, last.value),
  };
};

/** The `limit` largest positive values with their share of the total, and what the rest adds up to. */
export const shareBreakdown = (values: ChartValue[], limit: number): ShareBreakdown => {
  const positive = values.filter((v) => v.value > 0).sort((a, b) => b.value - a.value);
  const total = positive.reduce((sum, v) => sum + v.value, 0);
  const top = positive.slice(0, limit).map((v) => ({ ...v, share: total > 0 ? (v.value / total) * 100 : 0 }));
  const rest = positive.slice(limit);
  return {
    top,
    othersCount: rest.length,
    othersValue: rest.reduce((sum, v) => sum + v.value, 0),
  };
};

/** "Maximum March: 900 €, minimum July: 200 €" — the extremes of a series, for one without an order (weekdays). */
export const describeExtremes = (stats: SeriesStats, fmt: SummaryFormat) =>
  [
    fmt.text.peak(stats.peak.label, fmt.amount(stats.peak.value)),
    fmt.text.low(stats.low.label, fmt.amount(stats.low.value)),
  ].join(", ");

/** "Maximum March: 900 €, minimum July: 200 €, trending up" — the extremes and trend of a series over time. */
export const describeSeries = (stats: SeriesStats, fmt: SummaryFormat) =>
  `${describeExtremes(stats, fmt)}, ${fmt.text.trend[stats.trend]}`;

/** "Food 300 € (50 %), Rent 200 € (33,3 %), 2 others 100 €" — a breakdown, largest first. */
export const describeShares = (breakdown: ShareBreakdown, fmt: SummaryFormat) => {
  const parts = breakdown.top.map((v) => fmt.text.share(v.label, fmt.amount(v.value), fmt.pct(v.share)));
  if (breakdown.othersCount > 0) {
    parts.push(fmt.text.others(breakdown.othersCount, fmt.amount(breakdown.othersValue)));
  }
  return parts.join(", ");
};

const capitalize = (s: string) => s.charAt(0).toLocaleUpperCase() + s.slice(1);

/**
 * The full summary: the chart's title, then its phrases as one sentence —
 * empty ones dropped, the first capitalised, a final full stop.
 * "Monthly spending 2026. Total 9 000 €, maximum March: 900 €."
 */
export const summarize = (title: string, phrases: (string | false | null | undefined)[]) => {
  const kept = phrases.filter((p): p is string => typeof p === "string" && p.length > 0);
  if (kept.length === 0) {
    return title;
  }
  return `${title}. ${capitalize(kept.join(", "))}.`;
};
