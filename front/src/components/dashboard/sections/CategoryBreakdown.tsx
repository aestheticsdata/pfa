"use client";

import { CategoryColorDot } from "@components/categories/CategoryColorDot";
import { CATEGORY_FALLBACK } from "@components/categories/helpers/categoryColors";
import ProjectionBasisCaption from "@components/dashboard/sections/ProjectionBasisCaption";
import useDatePickerWrapperStore from "@components/datePickerWrapper/store";
import { CardSectionHeader } from "@components/shared/CardSectionHeader";
import { EmptyState } from "@components/shared/EmptyState";
import GlowCard from "@components/shared/GlowCard";
import { MONTHLY } from "@components/spendings/config/constants";
import { categoryTrend } from "@components/spendings/helpers/categoryTrend";
import { categoryKey } from "@components/spendings/helpers/endOfMonthProjection";
import useCategoryTrends from "@components/spendings/services/useCategoryTrends";
import useEndOfMonthProjection from "@components/spendings/services/useEndOfMonthProjection";
import useSpendings from "@components/spendings/services/useSpendings";
import SpendingsListModal from "@components/spendings/spendingsListModal/SpendingsListModal";
import { Tooltip } from "@components/ui/tooltip";
import useDateLocale from "@i18n/useDateLocale";
import useFormat from "@i18n/useFormat";
import useTranslations from "@i18n/useTranslations";
import {
  CategoryTooltipContent,
  CategoryTrend,
  categoriesToSegments,
  describeShares,
  StackedBar,
  shareBreakdown,
  summarize,
  useSummaryFormat,
} from "@lib/dataviz";
import { ProjectionSourceSchema } from "@src/schemas/dashboard";
import { format } from "date-fns";
import { useState } from "react";

import type { BarHover } from "@lib/dataviz";
import type { CategoryTrendPoint } from "@src/schemas/stats";

const FALLBACK_COLOR = CATEGORY_FALLBACK;
/** How many categories the bar's spoken summary names before grouping the rest. */
const SUMMARY_TOP = 3;

/**
 * Monthly category breakdown — stacked bar + list, click a row for details.
 *
 * Each row also carries where its category is heading by the end of the month
 * (PFA-181), read off the same reference month as the dashboard's global
 * projection: the two are slices of one figure, never two rival estimates.
 */
const CategoryBreakdown = () => {
  const { euro, pct1 } = useFormat();
  const summaryFormat = useSummaryFormat();
  const dashboardText = useTranslations("dashboard");
  const common = useTranslations("common");
  const dateLocale = useDateLocale();
  const from = useDatePickerWrapperStore((state) => state.from);
  const { data } = useCategoryTrends(MONTHLY);
  const trends = data?.trends;
  const { remainders, source } = useEndOfMonthProjection();
  const { spendingsByMonth } = useSpendings();
  const [selected, setSelected] = useState<CategoryTrendPoint | null>(null);
  const [hover, setHover] = useState<BarHover<number> | null>(null);
  const { categoryBreakdown: t } = dashboardText;

  const counts = new Map<string, number>();
  for (const s of spendingsByMonth ?? []) {
    const key = (s.category ?? t.uncategorized).toLowerCase();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const list = trends ?? [];
  const total = list.reduce((a, c) => a + c.value, 0) || 1;
  const monthLabel = format(from ?? new Date(), "MMMM yyyy", { locale: dateLocale });

  /**
   * Where a category lands by the end of the month: its realized total plus what
   * the reference month still expects. Undefined where nothing more is expected —
   * a figure repeating the realized amount would say nothing.
   *
   * Joined on the raw category, never the displayed name: uncategorized shows a
   * translated label, which would stop matching in another locale. Defined once
   * so the row, the tooltip and the drill-down modal cannot drift (PFA-182).
   */
  const projectedTotal = (category: CategoryTrendPoint): number | undefined => {
    const remainder = remainders.get(categoryKey(category.category)) ?? 0;
    return remainder > 0 ? category.value + remainder : undefined;
  };

  // One derived row per category, shared by the list AND the hover tooltip so
  // both render identical values (no recompute). Order matches the bar segments.
  const rows = list.map((category) => {
    const name = category.category ?? t.uncategorized;
    return {
      category,
      color: category.categoryColor ?? FALLBACK_COLOR,
      name,
      count: counts.get(name.toLowerCase()) ?? 0,
      pct: (category.value / total) * 100,
      total: category.value,
      trend: categoryTrend(category.value, category.previousValue, { stable: t.trendStable, fresh: t.trendNew }),
      projected: projectedTotal(category),
    };
  });

  // Screen-reader summary of the stacked bar: the largest categories and their
  // shares; every category is listed with its figures right below (PFA-326).
  const barSummary = summarize(t.barAria, [
    summaryFormat.text.total(summaryFormat.amount(rows.reduce((sum, row) => sum + row.total, 0))),
    describeShares(
      shareBreakdown(
        rows.map((row) => ({ label: row.name, value: row.total })),
        SUMMARY_TOP,
      ),
      summaryFormat,
    ),
  ]);

  return (
    <GlowCard
      as="section"
      data-testid="category-breakdown"
      className="flex max-h-137.5 min-h-80 flex-col gap-4 px-6 py-5"
    >
      <CardSectionHeader
        title={t.title}
        meta={t.meta(monthLabel)}
      />

      {list.length > 0 ? (
        <>
          <StackedBar
            testId="category-bar"
            segments={categoriesToSegments(list, common.category.uncategorized)}
            height={8}
            radius={4}
            ariaLabel={barSummary}
            onSegmentHover={(index, e) => setHover({ target: index, x: e.clientX, y: e.clientY })}
            onSegmentLeave={() => setHover(null)}
          />
          <div className="charts-categories-list flex min-h-0 flex-1 flex-col overflow-y-auto pr-1">
            {rows.map((row) => (
              <button
                key={row.name}
                type="button"
                data-testid="category-row"
                data-count={row.count}
                onClick={() => setSelected(row.category)}
                className="grid cursor-pointer grid-cols-[10px_minmax(0,1fr)_auto] items-center gap-3 border-b border-line-soft px-1 py-3 text-left text-sm transition-colors last:border-b-0 hover:bg-surface-hi sm:grid-cols-[10px_minmax(0,1fr)_58px_84px_58px]"
              >
                <CategoryColorDot color={row.color} />
                <span className="flex items-center gap-2 truncate">
                  <span className="truncate capitalize text-ink">{row.name}</span>
                  {row.count > 0 && (
                    <span className="num shrink-0 rounded bg-surface-hi px-1.5 text-2xs text-ink-4">{row.count}</span>
                  )}
                </span>
                <span className="num hidden text-right text-ink-2 sm:block">{pct1(row.pct)} %</span>
                <span className="flex flex-col items-end">
                  <span className="num text-ink">{euro(row.total)} €</span>
                  {row.projected != null && (
                    <span className="num text-2xs leading-tight text-ink-4">
                      {t.projected(`${euro(row.projected)} €`)}
                    </span>
                  )}
                </span>
                <CategoryTrend
                  {...row.trend}
                  className="hidden sm:flex"
                />
              </button>
            ))}
          </div>
          {/* Named only when a row actually carries a projection, so the card
              never explains a figure it is not showing. */}
          <ProjectionBasisCaption source={remainders.size > 0 ? source : ProjectionSourceSchema.enum.none} />
        </>
      ) : (
        <EmptyState className="py-10">{t.empty}</EmptyState>
      )}

      {/* Rendered unconditionally: the tooltip owns its fade in AND out, so it
          needs to outlive the hover it is fading away from. */}
      <Tooltip
        mode="cursor"
        point={hover ? { x: hover.x, y: hover.y } : null}
      >
        {hover && <CategoryTooltipContent datum={rows[hover.target]} />}
      </Tooltip>

      {selected && (
        <SpendingsListModal
          handleClickOutside={() => setSelected(null)}
          periodType={MONTHLY}
          categoryInfos={selected}
          total={selected.value}
          projected={projectedTotal(selected)}
        />
      )}
    </GlowCard>
  );
};

export default CategoryBreakdown;
