"use client";

import { DEMO_STATUS } from "@components/admin/config/demoAccounts";
import { countsOf } from "@components/admin/helpers/activityDisplay";
import { formatTimeLeft } from "@components/admin/helpers/demoAccountDisplay";
import { DEMO_QUOTA_LIMITS } from "@components/demo/config/demoQuota";
import GlowCard from "@components/shared/GlowCard";
import { StatTile } from "@components/shared/StatTile";
import useDateLocale from "@i18n/useDateLocale";
import useTranslations from "@i18n/useTranslations";
import { format, parseISO } from "date-fns";

import type { DemoActivity } from "@src/schemas/demoActivity";

interface ActivityStatsProps {
  activity: DemoActivity;
  now: Date;
}

/**
 * The activity screen's figures (PFA-339): deletion, actions, images used of the quota (PFA-347), and
 * the visitor's changes. On a phone, deletion and images only — the timeline tells the rest.
 */
const ActivityStats = ({ activity, now }: ActivityStatsProps) => {
  const text = useTranslations("adminActivity");
  const { duration } = useTranslations("admin");
  const dateLocale = useDateLocale();
  const counts = countsOf(activity.entries);
  // Only an account in use still has a deletion ahead; an expired or deleted one shows a dash.
  const deletesAt = activity.account.status === DEMO_STATUS.active ? activity.account.deletesAt : null;
  const pending = activity.account.status === DEMO_STATUS.pending;
  const stats = text.activity.stats;
  const sent = activity.images.length;
  const maxImages = activity.account.quotas?.images.max ?? DEMO_QUOTA_LIMITS.images;

  return (
    <GlowCard className="grid grid-cols-2 gap-x-6 gap-y-5 px-5.5 py-5 lg:grid-cols-4">
      <StatTile
        label={stats.deletion}
        value={deletesAt ? formatTimeLeft(parseISO(deletesAt), now, duration) : "—"}
        sub={
          deletesAt
            ? stats.deletionOn(format(parseISO(deletesAt), "d MMM HH:mm", { locale: dateLocale }))
            : pending
              ? stats.deletionPending
              : null
        }
      />
      <StatTile
        className="max-sm:hidden"
        label={stats.actions}
        value={counts.actions}
        sub={stats.sessions(counts.sessions)}
      />
      <StatTile
        label={stats.images}
        value={`${sent}/${maxImages}`}
        sub={stats.slotsLeft(Math.max(0, maxImages - sent))}
      />
      <StatTile
        className="max-sm:hidden"
        label={stats.changes}
        value={`${counts.created} · ${counts.updated} · ${counts.deleted}`}
        sub={stats.changesSub}
      />
    </GlowCard>
  );
};

export default ActivityStats;
