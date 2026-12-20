"use client";

import { DEMO_STATUS } from "@components/admin/config/demoAccounts";
import { demoDisplayName, formatTimeLeft } from "@components/admin/helpers/demoAccountDisplay";
import { DividedStrip } from "@components/shared/DividedStrip";
import { StatTile } from "@components/shared/StatTile";
import useDateLocale from "@i18n/useDateLocale";
import useTranslations from "@i18n/useTranslations";
import { format, parseISO } from "date-fns";

import type { DemoAccount } from "@src/schemas/demoAccounts";

const TILE = "bg-card px-5 py-4";

interface DemoAccountsStatsProps {
  accounts: DemoAccount[];
  now: Date;
}

/** The list's header figures (PFA-337, screen 01): links generated, accounts active, next deletion. */
const DemoAccountsStats = ({ accounts, now }: DemoAccountsStatsProps) => {
  const text = useTranslations("admin");
  const locale = useDateLocale();
  const { stats } = text;

  const oldest = accounts.at(-1);
  const active = accounts.filter((account) => account.status === DEMO_STATUS.active);
  const pending = accounts.filter((account) => account.status === DEMO_STATUS.pending).length;
  const next = active
    .filter((account) => account.deletesAt)
    .sort((a, b) => (a.deletesAt ?? "").localeCompare(b.deletesAt ?? ""))[0];

  return (
    <DividedStrip className="grid-cols-1 sm:grid-cols-3">
      <StatTile
        className={TILE}
        label={stats.generated}
        value={accounts.length}
        sub={oldest ? stats.generatedSub(format(parseISO(oldest.createdAt), "d MMM", { locale })) : null}
      />
      <StatTile
        className={TILE}
        label={stats.active}
        value={active.length}
        sub={stats.activeSub(pending)}
      />
      <StatTile
        className={TILE}
        label={stats.nextDeletion}
        value={next?.deletesAt ? format(parseISO(next.deletesAt), "d MMM", { locale }) : stats.none}
        sub={
          next?.deletesAt
            ? stats.nextDeletionSub(
                demoDisplayName(next, text.list.fallbackName),
                formatTimeLeft(parseISO(next.deletesAt), now, text.duration),
              )
            : null
        }
      />
    </DividedStrip>
  );
};

export default DemoAccountsStats;
