"use client";

import { CardSectionHeader } from "@components/shared/CardSectionHeader";
import GlowCard from "@components/shared/GlowCard";
import { WEEKLY } from "@components/spendings/config/constants";
import { categoryTrend } from "@components/spendings/helpers/categoryTrend";
import SpendingsListModal from "@components/spendings/spendingsListModal/SpendingsListModal";
import { Tooltip } from "@components/ui/tooltip";
import useFormat from "@i18n/useFormat";
import useTranslations from "@i18n/useTranslations";
import {
  CategoryTooltipContent,
  CategoryTrend,
  describeShares,
  StackedBar,
  shareBreakdown,
  summarize,
  useSummaryFormat,
} from "@lib/dataviz";
import { cn } from "@lib/utils";
import { ChevronDown } from "lucide-react";
import { useState } from "react";

import type { BreakdownRow } from "@components/spendings/interfaces/spendingCategoryBreakdownTypes";
import type { BarHover, CategoryTrendData } from "@lib/dataviz";

/** A breakdown row plus its derived trend badge — undefined while previous-week
 *  data is still loading (badge hidden until then). */
type BreakdownRowWithTrend = BreakdownRow & { trend?: CategoryTrendData };

// Persisted open/closed state of the detail list (COS-112). The segment bar stays
// visible whatever the state — it IS the collapsed summary (hover gives per-category
// detail), so folding the list only trades the breakdown table for sticky-zone height.
const COLLAPSE_KEY = "pfa:sp-catrep-collapsed";
const DETAIL_ID = "sp-catrep-detail";
/** How many categories the bar's spoken summary names before grouping the rest. */
const SUMMARY_TOP = 3;

// Lazy initial value: honour the stored choice, else default collapsed in the desktop
// sticky zone (≥ 768px, where the height matters) and expanded on mobile (not sticky).
// SSR renders `null` here (rows are client-fetched → empty), so reading window is safe.
const initialCollapsed = () => {
  if (typeof window === "undefined") {
    return true;
  }
  const stored = window.localStorage.getItem(COLLAPSE_KEY);
  if (stored !== null) {
    return stored === "1";
  }
  return window.matchMedia("(min-width: 768px)").matches;
};

// Has the user ever chosen a state? While they haven't, a first-visit hint nudges
// them to unfold — the reason collapsed-by-default is acceptable (see COS-112).
const initialHasStoredPref = () => typeof window !== "undefined" && window.localStorage.getItem(COLLAPSE_KEY) !== null;

interface SpendingCategoryBreakdownProps {
  rows: BreakdownRow[];
  rangeLabel: string;
}

/**
 * Full-width "Breakdown by category" pane for the current week.
 * Stacked bar + per-category swatch / name / count / % / amount / trend (the
 * trend compares each category to the previous week — COS-35).
 */
const SpendingCategoryBreakdown = ({ rows, rangeLabel }: SpendingCategoryBreakdownProps) => {
  const { euro, pct1 } = useFormat();
  const summaryFormat = useSummaryFormat();
  const spendings = useTranslations("spendings");
  const { breakdown: t } = spendings;
  const [selected, setSelected] = useState<BreakdownRow | null>(null);
  const [hover, setHover] = useState<BarHover<BreakdownRowWithTrend> | null>(null);
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [hasStoredPref, setHasStoredPref] = useState(initialHasStoredPref);

  const toggleCollapsed = () => {
    const next = !collapsed;
    setCollapsed(next);
    setHasStoredPref(true);
    window.localStorage.setItem(COLLAPSE_KEY, next ? "1" : "0");
  };

  if (rows.length === 0) {
    return null;
  }

  // First-visit discoverability nudge: only until a choice is stored, and only
  // when there is hidden detail to reveal.
  const showHint = !hasStoredPref && collapsed;

  // One derived row per category carrying its trend badge — shared by the list
  // AND the hover tooltip so both render the identical badge (no recompute). The
  // badge stays hidden while the previous-week data is still loading
  // (`previousValue` undefined) rather than flashing a wrong "new" (COS-35).
  const trendLabels = { stable: t.trendStable, fresh: t.trendNew };
  const rowsWithTrend: BreakdownRowWithTrend[] = rows.map((r) => ({
    ...r,
    trend: r.previousValue === undefined ? undefined : categoryTrend(r.total, r.previousValue, trendLabels),
  }));

  const caret = (
    <button
      type="button"
      data-testid="breakdown-toggle"
      onClick={toggleCollapsed}
      aria-expanded={!collapsed}
      aria-controls={DETAIL_ID}
      aria-label={collapsed ? t.expandAria : t.collapseAria}
      className="grid size-6 cursor-pointer place-items-center rounded-md text-ink-3 transition-colors hover:bg-surface-hi hover:text-ink"
    >
      <ChevronDown
        className={cn("size-4 transition-transform", !collapsed && "rotate-180")}
        aria-hidden
      />
    </button>
  );

  return (
    <GlowCard
      as="section"
      className="px-5.5 py-3.5"
    >
      {/* Compact margins (mb-3 / mb-2.5): this pane lives in the sticky zone,
          where height is taken directly from the day cards (COS-101). */}
      <CardSectionHeader
        className="mb-3"
        title={t.title}
        action={
          <div className="flex items-center gap-3 self-center">
            <span className="text-xs text-ink-4">
              {rangeLabel}
              {t.rangeSuffix}
            </span>
            {showHint ? (
              <Tooltip
                mode="anchor"
                side="bottom"
                content={t.expandHint}
              >
                {caret}
              </Tooltip>
            ) : (
              caret
            )}
          </div>
        }
      />

      {/* Grows from zero on mount and eases in place on a week change (COS-185).
          Replaces a hand-rolled copy of this very bar, so the hover now goes
          through the shared hit-testing: one labelled image for assistive tech
          instead of one per segment, the per-category detail being read from the
          list right below. */}
      <StackedBar
        animate
        testId="week-category-bar"
        className="mb-2.5"
        radius="var(--radius-sm)"
        segments={rowsWithTrend.map((r) => ({ label: r.name, value: r.total, color: r.color }))}
        // Spoken summary: the week's total and its largest categories (PFA-326);
        // every category follows with its figures in the list below.
        ariaLabel={summarize(t.barAria, [
          summaryFormat.text.total(summaryFormat.amount(rowsWithTrend.reduce((sum, r) => sum + r.total, 0))),
          describeShares(
            shareBreakdown(
              rowsWithTrend.map((r) => ({ label: r.name, value: r.total })),
              SUMMARY_TOP,
            ),
            summaryFormat,
          ),
        ])}
        onSegmentHover={(index, e) => setHover({ target: rowsWithTrend[index], x: e.clientX, y: e.clientY })}
        onSegmentLeave={() => setHover(null)}
      />

      <div
        id={DETAIL_ID}
        className="grid grid-rows-[1fr] [transition:grid-template-rows_0.24s_ease,opacity_0.2s_ease] data-[collapsed=true]:grid-rows-[0fr] data-[collapsed=true]:opacity-0 motion-reduce:transition-none"
        data-collapsed={collapsed}
      >
        <div
          className="min-h-0 overflow-hidden"
          inert={collapsed}
        >
          {/* min(400px,100%) so a narrow phone gets ONE full-width column instead of a
              forced 400px track overflowing to the right. */}
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(400px,100%),1fr))] gap-x-11 max-xs:grid-cols-1 max-xs:gap-x-0">
            {rowsWithTrend.map((r) => (
              <button
                key={r.key}
                type="button"
                onClick={() => setSelected(r)}
                className="-mx-2 grid w-full cursor-pointer grid-cols-[14px_minmax(0,1fr)_76px_88px_60px] items-center gap-3 rounded-md border-b border-line-soft px-2 py-1.75 text-left text-sm transition-colors duration-100 hover:bg-surface-hi max-xs:grid-cols-[14px_minmax(0,1fr)_auto] max-xs:grid-rows-[auto_auto] max-xs:gap-x-2.5 max-xs:gap-y-0.75"
              >
                <span
                  className="size-2 rounded-xs max-xs:row-span-2 max-xs:row-start-1 max-xs:self-center"
                  style={{ background: r.color }}
                />
                <span className="flex min-w-0 items-baseline gap-2 max-xs:col-start-2 max-xs:row-start-1">
                  <span className="truncate capitalize text-ink">{r.name}</span>
                  <span className="num shrink-0 rounded-full border border-line-soft bg-surface-base px-1.75 text-2xs leading-normal text-ink-3">
                    {r.count}
                  </span>
                </span>
                <span className="num text-right text-ink-2 max-xs:col-start-2 max-xs:row-start-2 max-xs:justify-self-start max-xs:text-left">
                  {pct1(r.pct)} %
                </span>
                <span className="num text-right text-ink max-xs:col-start-3 max-xs:row-start-1 max-xs:justify-self-end">
                  {euro(r.total)} €
                </span>
                <span className="max-xs:col-start-3 max-xs:row-start-2 max-xs:justify-self-end">
                  {r.trend && <CategoryTrend {...r.trend} />}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Rendered unconditionally: the tooltip owns its fade in AND out, so it
          needs to outlive the hover it is fading away from. */}
      <Tooltip
        mode="cursor"
        point={hover ? { x: hover.x, y: hover.y } : null}
      >
        {hover && <CategoryTooltipContent datum={hover.target} />}
      </Tooltip>

      {selected && (
        <SpendingsListModal
          handleClickOutside={() => setSelected(null)}
          periodType={WEEKLY}
          categoryInfos={{
            value: selected.total,
            category: selected.category,
            categoryColor: selected.color,
          }}
          total={selected.total}
        />
      )}
    </GlowCard>
  );
};

export default SpendingCategoryBreakdown;
