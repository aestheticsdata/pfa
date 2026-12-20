"use client";

import DemoAccountActions from "@components/admin/list/DemoAccountActions";
import DemoDeletionCell from "@components/admin/list/DemoDeletionCell";
import DemoQuotaChips from "@components/admin/list/DemoQuotaChips";
import DemoRecipientCell from "@components/admin/list/DemoRecipientCell";
import DemoStatusCell from "@components/admin/list/DemoStatusCell";
import GlowCard from "@components/shared/GlowCard";
import useDateLocale from "@i18n/useDateLocale";
import { format, parseISO } from "date-fns";

import type { DemoAccountRowProps } from "@components/admin/interfaces/demoAccountTypes";

interface DemoAccountCardProps extends DemoAccountRowProps {
  now: Date;
}

/** One account on a phone (PFA-337, screen 10): the table's columns, stacked. */
const DemoAccountCard = ({ account, name, onEdit, now }: DemoAccountCardProps) => {
  const locale = useDateLocale();

  return (
    <GlowCard className="flex flex-col gap-3.5 px-4 py-4">
      <div className="flex items-start justify-between gap-3">
        <DemoRecipientCell
          account={account}
          name={name}
        />
        <span className="num shrink-0 text-xs text-ink-4">
          {format(parseISO(account.createdAt), "d MMM", { locale })}
        </span>
      </div>
      <DemoStatusCell account={account} />
      <DemoDeletionCell
        account={account}
        now={now}
      />
      <DemoQuotaChips quotas={account.quotas} />
      <DemoAccountActions
        account={account}
        name={name}
        onEdit={onEdit}
        withCopyIcons
      />
    </GlowCard>
  );
};

export default DemoAccountCard;
