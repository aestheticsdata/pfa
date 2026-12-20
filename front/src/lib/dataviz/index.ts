// pfa data-viz lib — lightweight, themed SVG charts.

export { default as AnimatedNumber } from "@lib/dataviz/AnimatedNumber";
export {
  categoriesToBars,
  categoriesToSegments,
  weeklyTotalsToBars,
} from "@lib/dataviz/adapters";
export { default as BarChart } from "@lib/dataviz/BarChart";
export { default as CategoryTooltipContent } from "@lib/dataviz/CategoryTooltipContent";
export { default as CategoryTrend } from "@lib/dataviz/CategoryTrend";
export { BAR_ORIENTATION, DONUT_VARIANT, TREND_DIRECTION } from "@lib/dataviz/constants";
export { default as Donut } from "@lib/dataviz/Donut";
export { default as LineChart } from "@lib/dataviz/LineChart";
export { default as ProgressTrack } from "@lib/dataviz/ProgressTrack";
export { default as StackedBar } from "@lib/dataviz/StackedBar";
export {
  describeExtremes,
  describeSeries,
  describeShares,
  labelValues,
  seriesStats,
  shareBreakdown,
  summarize,
  trendOf,
} from "@lib/dataviz/summary";
export { default as useCountUp } from "@lib/dataviz/useCountUp";
export { default as useCursorHover } from "@lib/dataviz/useCursorHover";
export { default as useElementWidth } from "@lib/dataviz/useElementWidth";
export { default as useSummaryFormat } from "@lib/dataviz/useSummaryFormat";
export { default as useTween } from "@lib/dataviz/useTween";
export { default as useTweenTo } from "@lib/dataviz/useTweenTo";

export type {
  ChartShare,
  ChartValue,
  SeriesStats,
  ShareBreakdown,
  SummaryFormat,
} from "@lib/dataviz/interfaces/chartSummaryTypes";
export type {
  AxisMarker,
  BarDatum,
  BarHover,
  CategoryTooltipDatum,
  CategoryTrendData,
  DonutSegment,
  LinePoint,
  LineSeries,
  SeriesDot,
  TrendDirection,
} from "@lib/dataviz/interfaces/dataVizTypes";
