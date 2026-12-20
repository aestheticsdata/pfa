import type { TrendDirection } from "@lib/dataviz/interfaces/dataVizTypes";
import type frChartSummary from "@text/fr/chartSummary";

/** One labelled figure of a chart (a month, a category, a day…), the unit every summary helper reads. */
export interface ChartValue {
  label: string;
  value: number;
}

/** A chart value with its share of the whole, in percent (0–100). */
export interface ChartShare extends ChartValue {
  share: number;
}

/** The largest values of a breakdown, plus what the rest adds up to. */
export interface ShareBreakdown {
  top: ChartShare[];
  othersCount: number;
  othersValue: number;
}

/** The key figures of a series: total, average, extremes and where it is heading. */
export interface SeriesStats {
  total: number;
  average: number;
  peak: ChartValue;
  low: ChartValue;
  first: ChartValue;
  last: ChartValue;
  trend: TrendDirection;
}

/** The copy of the chart summaries, in the active locale. */
export type ChartSummaryText = typeof frChartSummary;

/** What a summary phrase needs to speak: the copy and the locale-bound number formatters. */
export interface SummaryFormat {
  text: ChartSummaryText;
  amount: (n: number) => string;
  pct: (n: number) => string;
}
