"use client";

import ActivityEntryRow from "@components/admin/activity/ActivityEntryRow";
import { groupByDay } from "@components/admin/helpers/activityDisplay";
import { CardSectionHeader } from "@components/shared/CardSectionHeader";
import { EmptyState } from "@components/shared/EmptyState";
import GlowCard from "@components/shared/GlowCard";
import useDateLocale from "@i18n/useDateLocale";
import useTranslations from "@i18n/useTranslations";
import { format, parseISO } from "date-fns";

import type { DemoActivityEntry } from "@src/schemas/demoActivity";

interface ActivityTimelineProps {
  entries: DemoActivityEntry[];
}

/** The visitor's actions by day, oldest first (PFA-339, screens 05 and 11). */
const ActivityTimeline = ({ entries }: ActivityTimelineProps) => {
  const text = useTranslations("adminActivity");
  const dateLocale = useDateLocale();
  const days = groupByDay(entries);

  return (
    <GlowCard
      as="section"
      className="flex flex-col gap-4 px-5.5 py-5"
    >
      <CardSectionHeader
        title={text.activity.timeline.title}
        meta={entries.length > 0 ? text.activity.timeline.meta(entries.length) : undefined}
      />
      {days.length === 0 ? (
        <EmptyState className="flex flex-col items-center gap-2 py-10">
          <span className="text-sm text-ink-3">{text.activity.timeline.emptyTitle}</span>
          <span className="max-w-sm text-sm text-ink-2">{text.activity.timeline.emptyBody}</span>
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-5">
          {days.map((day) => (
            <section
              key={day.day}
              className="flex flex-col gap-3"
            >
              <h3 className="num pl-10 text-xs tracking-wider text-ink-4 uppercase">
                {format(parseISO(day.day), "d MMM yyyy", { locale: dateLocale })}
              </h3>
              <ol className="flex flex-col">
                {day.entries.map((entry) => (
                  <ActivityEntryRow
                    key={entry.id}
                    entry={entry}
                  />
                ))}
              </ol>
            </section>
          ))}
        </div>
      )}
    </GlowCard>
  );
};

export default ActivityTimeline;
