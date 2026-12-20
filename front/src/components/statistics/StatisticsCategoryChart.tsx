"use client";

import { CardTitle } from "@components/shared/CardSectionHeader";
import GlowCard from "@components/shared/GlowCard";
import { LegendItem } from "@components/shared/LegendItem";
import { monthLongLabels, monthShortLabels, niceCeil } from "@components/statistics/helpers/statisticsData";
import useDateLocale from "@i18n/useDateLocale";
import useFormat from "@i18n/useFormat";
import useTranslations from "@i18n/useTranslations";
import { describeSeries, labelValues, seriesStats, summarize } from "@lib/dataviz/summary";
import useElementWidth from "@lib/dataviz/useElementWidth";
import useSummaryFormat from "@lib/dataviz/useSummaryFormat";
import useTweenTo from "@lib/dataviz/useTweenTo";

import type { CategorySeries } from "@components/statistics/interfaces/statisticsCategoryChartTypes";

interface StatisticsCategoryChartProps {
  year: number;
  series: CategorySeries[];
  /** Number of leading months to plot (elapsed months for the current year). */
  monthsCount: number;
  compareYear: number;
  compareEnabled: boolean;
  now: Date;
}

const H = 340;
const PAD_T = 28;
const PAD_B = 54;
const PAD_L = 52;
const PAD_R = 16;
/** Compare-year ghost bars: same hue as their category, faded back behind it. */
const GHOST_OPACITY = 0.25;
/** Half the width a ghost bar gains over the bar it sits behind, in px. */
const GHOST_BLEED = 2.5;
/** Ghosts rise and sink, and the Y scale glides, over this long. */
const COMPARE_ANIM_MS = 420;
const Y0 = H - PAD_B; // 286
const PLOT_H = Y0 - PAD_T; // 258

const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i);

/** "Monthly spendings by category" — grouped bars, one group per month and
 *  one bar per selected category. All data is real (from /statistics). */
const StatisticsCategoryChart = ({
  year,
  series,
  monthsCount,
  compareYear,
  compareEnabled,
  now,
}: StatisticsCategoryChartProps) => {
  const { euro0 } = useFormat();
  const statistics = useTranslations("statistics");
  const dateLocale = useDateLocale();
  const monthLabels = monthShortLabels(dateLocale);
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const summaryFormat = useSummaryFormat();

  const months = Math.max(1, monthsCount);
  const isCurrentYear = year === now.getFullYear();
  const cm = now.getMonth();

  const plotted = (monthly: number[]) => range(months).map((m) => monthly[m] ?? 0);
  // Same months on both years — the ghosts answer "and last year, over this very
  // period?", so a compare year with no spend on any selected category draws nothing.
  // Deliberately blind to the toggle: every compare element stays mounted as long as
  // the data exists, so it can animate both ways and, above all, so the card's height
  // never depends on the toggle — a legend line appearing there shoves the whole
  // page down (PFA-163). `showCompare` is the one that follows the switch.
  const hasCompareData = series.some((s) => plotted(s.compareMonthly).some((value) => value > 0));
  const showCompare = compareEnabled && hasCompareData;
  const dataMax = Math.max(
    1,
    ...series.flatMap((s) => plotted(s.monthly)),
    ...(showCompare ? series.flatMap((s) => plotted(s.compareMonthly)) : []),
  );
  const yMax = niceCeil(dataMax);

  // Two tweens carry every bit of motion in this chart, in JS rather than CSS: SVG
  // geometry only transitions where the browser exposes `y`/`height` to CSS, and a
  // reduced-motion rule kills it outright — which left the toggle looking dead (PFA-165).
  // `reveal` raises the ghosts out of the baseline and sinks them back; `scaleMax`
  // glides the whole plot when taking last year in changes the ceiling.
  const reveal = useTweenTo(showCompare ? 1 : 0, COMPARE_ANIM_MS);
  const scaleMax = useTweenTo(yMax, COMPARE_ANIM_MS);

  const plotW = Math.max(0, width - PAD_L - PAD_R);
  const slotW = plotW / months;
  const groupW = slotW * 0.62;
  const n = series.length;
  const gap = n > 1 ? 7 : 0;
  const barW = n > 0 ? (groupW - gap * (n - 1)) / n : 0;
  // The ghost sits behind its bar, on the same axis — one position per category
  // whatever the comparison is doing, so three compared categories stay three bars
  // per month and not six. It overflows on both sides so it reads when last year
  // was the smaller of the two, capped to keep 2px of air between neighbours.
  const ghostBleed = n > 1 ? Math.max(0, Math.min(GHOST_BLEED, (gap - 2) / 2)) : GHOST_BLEED;
  const ghostW = barW + ghostBleed * 2;
  const labelFont = n >= 3 ? 8 : 9.5;

  /** Cumulated spend over the plotted months — Jan → current month, or the full year for a past one. */
  const plottedTotal = (monthly: number[]) => plotted(monthly).reduce((sum, value) => sum + value, 0);

  const cx = (m: number) => PAD_L + slotW * (m + 0.5);
  const yFor = (v: number) => Y0 - (Math.max(0, v) / scaleMax) * PLOT_H;

  // Gridlines never move; only the figures on them do, so they follow the tween and
  // count to the new ceiling with the bars.
  const gridRows = range(5).map((i) => ({
    y: Y0 - (i * PLOT_H) / 4,
    value: (scaleMax * i) / 4,
  }));

  const period = isCurrentYear ? statistics.ytdSubtitle(year, monthLabels[months - 1]) : `${year}`;
  const subtitle = showCompare ? statistics.categoryChart.subtitleCompare(period, compareYear) : period;

  // Spoken summary (PFA-326): per category, its total over the plotted months,
  // then — over two months or more — its peak, low and trend; the compare
  // year's total when the comparison shows.
  const longMonths = monthLongLabels(dateLocale);
  const chartSummary = summarize(
    showCompare
      ? statistics.categoryChart.ariaLabelCompare(year, compareYear)
      : statistics.categoryChart.ariaLabel(year),
    series.length > 0
      ? series.map((s) => {
          const stats = seriesStats(labelValues(plotted(s.monthly), longMonths));
          const details = [
            summaryFormat.text.total(summaryFormat.amount(plottedTotal(s.monthly))),
            stats && months > 1 && describeSeries(stats, summaryFormat),
            showCompare &&
              summaryFormat.text.compareTotal(compareYear, summaryFormat.amount(plottedTotal(s.compareMonthly))),
          ].filter(Boolean);
          return summaryFormat.text.named(s.name, details.join(", "));
        })
      : [summaryFormat.text.empty],
  );

  return (
    <GlowCard
      as="section"
      className="px-6 py-5.5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <div>
          <CardTitle>{statistics.categoryChart.title}</CardTitle>
          <p className="mt-0.5 text-xs text-ink-4">{subtitle}</p>
        </div>
        <div className="flex flex-wrap items-start gap-4.5 text-xs text-ink-3">
          {series.map((s) => (
            <div
              key={s.name}
              className="flex flex-col items-end gap-1"
            >
              <LegendItem
                className="capitalize"
                swatch={
                  // Solid chip + faded chip, in that order: the legend swatch mirrors
                  // the bar and the ghost behind it, so nothing else has to explain them.
                  <span className="inline-flex items-center gap-0.5">
                    <i
                      className="inline-block size-2.5 rounded-xs"
                      style={{ background: s.color }}
                    />
                    {hasCompareData && (
                      <i
                        className="inline-block size-2.5 rounded-xs transition-opacity duration-300 ease-out"
                        style={{ background: s.color, opacity: showCompare ? GHOST_OPACITY : 0 }}
                      />
                    )}
                  </span>
                }
              >
                {s.name}
              </LegendItem>
              <span className="num text-ink-2">{euro0(plottedTotal(s.monthly))} €</span>
              {hasCompareData && (
                <span
                  className="num text-ink-4 transition-opacity duration-300 ease-out"
                  style={{ opacity: showCompare ? 1 : 0 }}
                  aria-hidden={!showCompare}
                >
                  {statistics.categoryChart.compareTotal(compareYear, euro0(plottedTotal(s.compareMonthly)))}
                </span>
              )}
            </div>
          ))}
        </div>
      </div>

      <div
        ref={ref}
        className="mt-4.5 w-full"
      >
        {width > 0 && (
          <svg
            viewBox={`0 0 ${width} ${H}`}
            width={width}
            height={H}
            className="block"
            role="img"
            aria-label={chartSummary}
          >
            {/* grid + y labels */}
            {gridRows.map((row) => (
              // Keyed by its gridline, which never moves: the figure on it changes on
              // every frame of a rescale.
              <g key={`grid-${row.y}`}>
                <line
                  x1={PAD_L}
                  x2={width - PAD_R}
                  y1={row.y}
                  y2={row.y}
                  stroke="var(--line-soft)"
                  strokeWidth={1}
                />
                <text
                  x={PAD_L - 12}
                  y={row.y + 3}
                  fontSize={10}
                  textAnchor="end"
                  fill="var(--ink-4)"
                  className="num"
                >
                  {euro0(row.value)}
                </text>
              </g>
            ))}

            {/* grouped bars — every ghost of the group first, so a wide ghost never
                bleeds over the solid bar of the next category */}
            {range(months).map((m) => {
              const gx = cx(m) - groupW / 2;
              return (
                <g key={`m-${m}`}>
                  {hasCompareData &&
                    series.map((s, i) => {
                      const cv = s.compareMonthly[m] ?? 0;
                      if (cv <= 0) return null;
                      // Height, not opacity: the ghost rises out of the baseline when the
                      // comparison comes on and sinks back into it when it goes.
                      const ghostH = (Y0 - yFor(cv)) * reveal;
                      if (ghostH <= 0.5) return null;
                      return (
                        <rect
                          key={`ghost-${s.name}`}
                          x={gx + i * (barW + gap) - ghostBleed}
                          y={Y0 - ghostH}
                          width={ghostW}
                          height={ghostH}
                          rx={3}
                          fill={s.color}
                          opacity={GHOST_OPACITY}
                        />
                      );
                    })}
                  {series.map((s, i) => {
                    const v = s.monthly[m] ?? 0;
                    if (v <= 0) return null;
                    const bx = gx + i * (barW + gap);
                    const by = yFor(v);
                    return (
                      <g key={s.name}>
                        <rect
                          x={bx}
                          y={by}
                          width={barW}
                          height={Y0 - by}
                          rx={3}
                          fill={s.color}
                          opacity={0.9}
                        />
                        {/* Always above its own bar, never above the ghost: a month where
                            last year dwarfs this one would otherwise hang this year's small
                            figure at the top of the ghost, as if it were the ghost's own.
                            Rides the scale tween like the bar, `by` being tweened. */}
                        <text
                          x={bx + barW / 2}
                          y={by - 6}
                          className="num"
                          fontSize={labelFont}
                          textAnchor="middle"
                          fill="var(--ink-2)"
                        >
                          {euro0(v)}
                        </text>
                      </g>
                    );
                  })}
                </g>
              );
            })}

            {/* x labels */}
            {range(months).map((m) => (
              <text
                key={`x-${m}`}
                x={cx(m)}
                y={Y0 + 20}
                fontSize={11}
                textAnchor="middle"
                fill={isCurrentYear && m === cm ? "var(--ink)" : "var(--ink-3)"}
              >
                {monthLabels[m]}
              </text>
            ))}
          </svg>
        )}
      </div>
    </GlowCard>
  );
};

export default StatisticsCategoryChart;
