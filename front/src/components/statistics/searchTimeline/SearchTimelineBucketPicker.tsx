import { SEARCH_TIMELINE_BUCKET } from "@components/statistics/helpers/searchTimelineData";
import { AMOUNT_BAND_H } from "@components/statistics/searchTimeline/constants";
import { matchBucketStep } from "@components/statistics/searchTimeline/helpers/searchTimelineLayout";
import useDateLocale from "@i18n/useDateLocale";
import useFormat from "@i18n/useFormat";
import useTranslations from "@i18n/useTranslations";
import { format, parseISO } from "date-fns";

import type { SearchTimelineBucketSize, TimelinePoint } from "@components/statistics/interfaces/searchTimelineTypes";
import type { useCursorHover } from "@lib/dataviz";
import type { KeyboardEvent } from "react";

interface SearchTimelineBucketPickerProps {
  points: TimelinePoint[];
  bucket: SearchTimelineBucketSize;
  /** The chart's hover state: the keyboard selection drives the same crosshair and tooltip. */
  cursor: ReturnType<typeof useCursorHover<number>>;
  onOpen: (index: number) => void;
}

/**
 * Keyboard path to the amount band's buckets (PFA-324): a transparent slider laid
 * over the band, outside the chart's `role="img"`. The arrows walk the buckets
 * holding a match and show the crosshair and tooltip a hover would; Enter opens
 * the bucket's week in Spendings, like a click. `pointer-events-none`: the mouse
 * keeps going to the band underneath, so nothing changes for it.
 */
const SearchTimelineBucketPicker = ({ points, bucket, cursor, onOpen }: SearchTimelineBucketPickerProps) => {
  const { euro } = useFormat();
  const dateLocale = useDateLocale();
  const { searchTimeline: t } = useTranslations("statistics");
  const counts = points.map((point) => point.count);
  const active = cursor.hover?.data ?? null;
  const point = active !== null ? points[active] : undefined;

  // Placed at the bucket's centre, the anchor the bars and the hover use.
  const select = (picker: HTMLElement, index: number) => {
    const rect = picker.getBoundingClientRect();
    cursor.show(rect.left + ((index + 0.5) / points.length) * rect.width, rect.top + rect.height / 2, index);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if ((event.key === "Enter" || event.key === " ") && active !== null) {
      event.preventDefault();
      onOpen(active);
      return;
    }
    const next = matchBucketStep(counts, active, event.key);
    if (next === null) return;
    event.preventDefault();
    select(event.currentTarget, next);
  };

  const describe = (selected: TimelinePoint) => {
    const date =
      bucket === SEARCH_TIMELINE_BUCKET.day
        ? format(parseISO(selected.date), "EEEE d MMMM yyyy", { locale: dateLocale })
        : t.tooltip.weekOf(format(parseISO(selected.date), "d MMMM yyyy", { locale: dateLocale }));
    const detail =
      selected.count > 0 ? `${euro(selected.total)} € · ${t.tooltip.spendings(selected.count)}` : t.tooltip.noSpend;
    return t.bucketValue(date, detail);
  };

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={t.bucketPicker}
      aria-valuemin={0}
      aria-valuemax={points.length - 1}
      aria-valuenow={active ?? 0}
      aria-valuetext={point ? describe(point) : undefined}
      data-testid="search-timeline-bucket-picker"
      // Focus lands on the latest bucket holding a match: the most recent period.
      onFocus={(event) => {
        const latest = matchBucketStep(counts, null, "End");
        if (latest !== null) select(event.currentTarget, latest);
      }}
      onBlur={cursor.clear}
      onKeyDown={onKeyDown}
      className="pointer-events-none absolute inset-x-0 top-0"
      style={{ height: AMOUNT_BAND_H }}
    />
  );
};

export default SearchTimelineBucketPicker;
