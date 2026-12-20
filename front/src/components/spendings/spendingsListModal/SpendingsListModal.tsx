"use client";

import { CATEGORY_FALLBACK } from "@components/categories/helpers/categoryColors";
import useDatePickerWrapperStore from "@components/datePickerWrapper/store";
import { useFocusReturn } from "@components/shared/hooks/useFocusReturn";
import { DATE_FORMAT, MONTHLY } from "@components/spendings/config/constants";
import useSpendings from "@components/spendings/services/useSpendings";
import {
  groupSpendingsByLabelPattern,
  MIN_NAMED_PATTERN_GROUPS,
} from "@components/spendings/spendingsListModal/helpers/groupSpendingsByLabelPattern";
import LabelPatternBreakdown from "@components/spendings/spendingsListModal/LabelPatternBreakdown";
import { buildSpendingsPath } from "@helpers/dateRoute";
import useDateLocale from "@i18n/useDateLocale";
import useFormat from "@i18n/useFormat";
import useTranslations from "@i18n/useTranslations";
import { cn } from "@lib/utils";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { format, parseISO } from "date-fns";
import { ChevronRight, Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import type { CategoryProps } from "@components/common/interfaces/categoryTypes";
import type { PeriodType } from "@components/spendings/interfaces/periodTypes";
import type { SpendingItem } from "@components/spendings/interfaces/spendingListTypes";

interface SpendingsListModalProps {
  handleClickOutside: () => void;
  periodType: PeriodType;
  categoryInfos: CategoryProps;
  total: number;
  /** The category's end-of-month projection (PFA-182). Optional: the weekly
   *  breakdown this modal is shared with has none, and neither has a category
   *  the reference month expects nothing more from. */
  projected?: number;
}

const FALLBACK_COLOR = CATEGORY_FALLBACK;

/**
 * A header figure: the amount in tabular mono with the currency symbol set
 * smaller and dimmer beside it, so the digits carry the line. `muted` steps the
 * figure back in colour AND weight — only one amount in the header is at full
 * intensity, and it is the realized total.
 */
const HeaderAmount = ({ amount, muted }: { amount: string; muted?: boolean }) => (
  <span className={cn("num text-lg leading-none", muted ? "font-medium text-ink-2" : "font-semibold text-ink")}>
    {amount}
    {/* Weight is inherited on purpose, so the symbol follows its figure. */}
    <span className="ml-0.5 text-sm text-ink-4">€</span>
  </span>
);

const groupByDate = (spendings: SpendingItem[]): Record<string, SpendingItem[]> => {
  return spendings.reduce((acc: Record<string, SpendingItem[]>, curr) => {
    if (!acc[curr.date]) acc[curr.date] = [];
    acc[curr.date].push(curr);
    return acc;
  }, {});
};

/**
 * "Category detail" drill-down modal — shared by the Dashboard (monthly) and
 * Spendings (weekly) "Breakdown by category" widgets. Lists the clicked
 * category's spendings grouped by day, with running cumulative totals. Each day
 * card links back to the week that contains it. Design ported from
 * design_handoff_pfa/designs/assets/cat-detail.{js,css} onto pfa tokens.
 */
const SpendingsListModal = ({
  handleClickOutside,
  periodType,
  categoryInfos,
  total,
  projected,
}: SpendingsListModalProps) => {
  const { euro, pct1 } = useFormat();
  const texts = useTranslations("spendings");
  const dateLocale = useDateLocale();
  const { spendingsByWeek, spendingsByMonth } = useSpendings();
  const from = useDatePickerWrapperStore((state) => state.from);
  const to = useDatePickerWrapperStore((state) => state.to);
  const [searchTerm, setSearchTerm] = useState("");
  const [patternKey, setPatternKey] = useState<string | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  const { spendingsListModal: t } = texts;
  const isMonthly = periodType === MONTHLY;
  const pctWord = isMonthly ? t.monthWord : t.weekWord;
  const categoryColor = categoryInfos?.categoryColor ?? FALLBACK_COLOR;
  const targetCategory = categoryInfos.category ?? null;
  const normalizedSearchTerm = searchTerm.trim().toLowerCase();

  const visibleItems: SpendingItem[] = (
    isMonthly ? (spendingsByMonth ?? []) : (spendingsByWeek ?? []).flatMap((g) => g.items)
  ).filter((s) => (s.category ?? null) === targetCategory && s.label.toLowerCase().includes(normalizedSearchTerm));

  // Label patterns are read off what is on screen, so the widget follows the
  // search box. Under two named groups it has nothing to say and stays hidden —
  // and with it, whatever selection it was holding.
  const allPatternGroups = groupSpendingsByLabelPattern(visibleItems, targetCategory);
  const namedPatternCount = allPatternGroups.filter((group) => !group.isOther).length;
  const patternGroups = namedPatternCount >= MIN_NAMED_PATTERN_GROUPS ? allPatternGroups : [];
  const selectedPattern = patternGroups.find((group) => group.key === patternKey) ?? null;
  const selectedIDs = new Set(selectedPattern?.ids);

  // Picking a group narrows the day list only: the widget keeps ranking the whole
  // visible set, otherwise the group just clicked would jump to 100%.
  const listItems = selectedPattern ? visibleItems.filter((s) => selectedIDs.has(s.ID)) : visibleItems;

  const grouped = groupByDate(listItems);
  const groupedEntries = Object.entries(grouped);

  const dayTotal = (items: SpendingItem[]) => items.reduce((acc, s) => acc + Number(s.amount), 0);

  const cumulativeAt = (idx: number): number =>
    groupedEntries.slice(0, idx + 1).reduce((acc, [, items]) => acc + dayTotal(items), 0);

  const periodLabel = isMonthly
    ? from
      ? format(from, "MMMM yyyy", { locale: dateLocale })
      : ""
    : from && to
      ? `${format(from, "dd")} — ${format(to, "dd MMM yyyy", { locale: dateLocale })}`
      : "";

  // Click a day → jump to the Spendings page on the week that contains it. This is
  // a cross-page navigation (the modal opens from the Dashboard too), so it keeps
  // building a real href via buildSpendingsPath rather than an in-page nuqs setter.
  const goToDayWeek = (date: string) => {
    const dateISO = format(parseISO(date), DATE_FORMAT);
    router.push(buildSpendingsPath(dateISO));
    handleClickOutside();
  };

  const returnFocus = useFocusReturn();

  return (
    <DialogPrimitive.Root
      open
      onOpenChange={(isOpen) => {
        if (!isOpen) handleClickOutside();
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[200] bg-[oklch(0.02_0.004_250/0.62)] backdrop-blur-sm animate-in fade-in duration-150 ease-out" />
        <div className="pointer-events-none fixed inset-0 z-[201] grid place-items-center p-8 max-sm:p-3.5">
          <DialogPrimitive.Content
            data-testid="category-detail"
            className="pfa-card shadow-modal! pointer-events-auto flex max-h-[88vh] w-[min(1000px,94vw)] flex-col overflow-hidden outline-none animate-in fade-in slide-in-from-bottom-3.5 zoom-in-95 duration-200 max-sm:max-h-[92vh]"
            aria-describedby={undefined}
            ref={contentRef}
            // The search box must not take the focus on open: on a phone that
            // pops the software keyboard over the list nobody has read yet
            // (PFA-173). The panel itself takes it instead — Radix gives it
            // tabIndex -1 — so the focus trap, Escape and the focus handed back
            // to the trigger on close all keep working. It carries outline-none:
            // opened from the keyboard, that focus would otherwise ring the whole
            // card.
            onCloseAutoFocus={returnFocus}
            onOpenAutoFocus={(e) => {
              e.preventDefault();
              contentRef.current?.focus({ preventScroll: true });
            }}
            // Escape drops the pattern selection first, and only closes the modal
            // once there is none left to drop.
            onEscapeKeyDown={(e) => {
              if (!selectedPattern) return;
              e.preventDefault();
              setPatternKey(null);
            }}
          >
            {/* Identity on the left, figures on the right (PFA-183, handoff
                variant A). The rule between the two amounts is the second
                column's own left border, so it cannot outlive the projection. */}
            <div className="flex shrink-0 items-center gap-3.5 border-b border-line bg-[linear-gradient(180deg,oklch(1_0_0/0.045),oklch(1_0_0/0.018))] px-5.5 py-4.5 max-sm:flex-wrap max-sm:gap-y-3">
              <span
                className="size-7.5 shrink-0 rounded-md shadow-[inset_0_1px_0_oklch(1_0_0/0.25)]"
                style={{ background: categoryColor }}
              />
              <span className="flex min-w-0 flex-col gap-1">
                <DialogPrimitive.Title asChild>
                  <span className="truncate text-xl font-semibold capitalize tracking-snug text-ink">
                    {categoryInfos.category ?? t.noCategoryLabel}
                  </span>
                </DialogPrimitive.Title>
                {periodLabel && (
                  <span className="truncate text-2xs font-medium uppercase tracking-widest text-ink-4">
                    {periodLabel}
                  </span>
                )}
              </span>

              <span className="ml-auto flex items-stretch max-sm:order-5 max-sm:ml-0 max-sm:basis-full max-sm:justify-between">
                <span className="flex flex-col gap-1 px-4.5 text-right max-sm:px-0 max-sm:text-left">
                  <span className="text-2xs font-medium uppercase tracking-widest text-ink-4">{t.total}</span>
                  <HeaderAmount amount={euro(total)} />
                </span>
                {projected != null && (
                  <span className="flex flex-col gap-1 border-l border-line px-4.5 text-right max-sm:border-l-0 max-sm:px-0">
                    <span className="whitespace-nowrap text-2xs font-medium uppercase tracking-widest text-ink-4">
                      {t.projection}
                    </span>
                    <HeaderAmount
                      amount={euro(projected)}
                      muted
                    />
                  </span>
                )}
              </span>

              <DialogPrimitive.Close
                className="grid size-7.5 shrink-0 cursor-pointer place-items-center rounded-md border border-line bg-surface-hi text-ink-3 transition duration-100 hover:border-elec hover:bg-elec/12 hover:text-elec hover:ring-3 hover:ring-elec/16"
                aria-label={t.close}
              >
                <X
                  className="block"
                  size={13}
                  strokeWidth={2.5}
                />
              </DialogPrimitive.Close>
            </div>

            <div className="flex shrink-0 items-center gap-3.5 border-b border-line px-5.5 py-3.25">
              <span className="shrink-0 text-xs text-ink-3">{t.filter}&nbsp;:</span>
              <span className="relative block flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-4"
                  size={15}
                  strokeWidth={2}
                />
                <input
                  aria-label={t.searchPlaceholder}
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={t.searchPlaceholder}
                  className="w-full rounded-sm border border-line bg-surface-base py-2.25 pl-9 pr-3 text-sm text-ink outline-none transition duration-100 placeholder:text-ink-4 focus:border-elec focus:ring-3 focus:ring-elec/14"
                />
              </span>
            </div>

            <LabelPatternBreakdown
              groups={patternGroups}
              categoryColor={categoryColor}
              selectedKey={patternKey}
              onSelect={setPatternKey}
            />

            <div
              data-testid="category-detail-list"
              className="pfa-scroll-thin flex min-h-0 flex-auto flex-col gap-3.5 overflow-y-auto px-5.5 pb-5.5 pt-4"
            >
              {groupedEntries.length === 0 ? (
                <div className="py-10 text-center text-sm text-ink-4">
                  {normalizedSearchTerm ? t.noMatch : t.noSpendings}
                </div>
              ) : (
                groupedEntries.map(([date, items], i) => {
                  const cumulative = cumulativeAt(i);
                  const pct = total > 0 ? (cumulative / total) * 100 : 0;
                  return (
                    <button
                      key={date}
                      type="button"
                      data-testid="category-detail-day"
                      className="group w-full shrink-0 cursor-pointer overflow-hidden rounded-lg border border-line bg-surface-elev text-left transition duration-150 hover:-translate-y-px hover:border-elec hover:shadow-[0_0_0_1px_var(--elec),0_14px_34px_oklch(0.72_0.15_230/0.2)]"
                      title={t.seeWeek}
                      onClick={() => goToDayWeek(date)}
                    >
                      <div className="flex items-start justify-between gap-4 px-4.5 pt-3.75 group-hover:bg-[linear-gradient(180deg,oklch(0.72_0.15_230/0.06),transparent)] max-sm:flex-col max-sm:gap-2.5">
                        <div className="flex items-center gap-2 pt-0.75 text-base font-bold uppercase text-ink group-hover:text-elec">
                          {format(parseISO(date), "EEEE dd MMMM", {
                            locale: dateLocale,
                          })}
                          <ChevronRight
                            className="-translate-x-1 text-elec opacity-0 transition duration-150 group-hover:translate-x-0 group-hover:opacity-100"
                            size={15}
                            strokeWidth={2.5}
                          />
                        </div>
                        <div className="flex gap-5 max-sm:justify-between max-sm:self-stretch">
                          <div className="text-right">
                            <span className="mb-1.5 block text-2xs font-medium tracking-wider text-ink-4">
                              {t.dayTotal}
                            </span>
                            <span className="inline-block whitespace-nowrap rounded-sm border border-line bg-surface-hi px-3 py-1.5 font-mono text-sm font-semibold tabular-nums text-ink">
                              {euro(dayTotal(items))}
                              <span className="font-medium text-ink-3"> €</span>
                            </span>
                          </div>
                          <div className="text-right">
                            <span className="mb-1.5 block text-2xs font-medium tracking-wider text-ink-4">
                              {t.cumulativeTotal}
                            </span>
                            <span className="inline-block whitespace-nowrap rounded-sm border border-line bg-surface-hi px-3 py-1.5 font-mono text-sm font-semibold tabular-nums text-ink">
                              {euro(cumulative)}
                              <span className="font-medium text-ink-3"> €</span>
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="px-4.5 pb-3.25 pt-2.25 text-right font-mono text-xs font-medium tabular-nums text-accent-strong">
                        {Math.round(pct)}% {pctWord} ({pct1(pct)}%)
                      </div>

                      <div className="border-t border-line-soft bg-surface-base px-4.5 py-1.5">
                        {items.map((spending) => (
                          <div
                            key={spending.ID}
                            className="grid grid-cols-[10px_1fr_auto] items-center gap-3 border-b border-line-soft py-2.5 last:border-b-0"
                          >
                            <span
                              className="size-2 rounded-full"
                              style={{ background: categoryColor }}
                            />
                            <span className="text-sm text-ink">{spending.label}</span>
                            <span className="whitespace-nowrap text-right font-mono text-sm font-medium tabular-nums text-ink">
                              {euro(Number(spending.amount))}
                              <span className="font-normal text-ink-3"> €</span>
                            </span>
                          </div>
                        ))}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </DialogPrimitive.Content>
        </div>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
};

export default SpendingsListModal;
