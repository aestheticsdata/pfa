"use client";

import { DEMO_STATUS } from "@components/admin/config/demoAccounts";
import { ADMIN_PATHS } from "@components/admin/config/demoActivity";
import { formatTimeLeft, remainingPercent } from "@components/admin/helpers/demoAccountDisplay";
import DemoAccountActions from "@components/admin/list/DemoAccountActions";
import DemoQuotaChips from "@components/admin/list/DemoQuotaChips";
import DemoStatusBadge from "@components/admin/list/DemoStatusBadge";
import UnreadDot from "@components/admin/list/UnreadDot";
import GlowCard from "@components/shared/GlowCard";
import { MeterBar } from "@components/shared/MeterBar";
import { buttonVariants } from "@components/ui/button";
import useDateLocale from "@i18n/useDateLocale";
import useTranslations from "@i18n/useTranslations";
import { format, parseISO } from "date-fns";
import { Activity } from "lucide-react";
import Link from "next/link";

import type { DemoAccountRowProps } from "@components/admin/interfaces/demoAccountTypes";

interface DemoAccountCardProps extends DemoAccountRowProps {
  now: Date;
}

/**
 * One account on a phone (PFA-347, screen 10): name and badge, recipient and creation, one line of
 * state with the time left, the quotas, then "Activity" and the copy / edit / delete icons.
 */
const DemoAccountCard = ({ account, name, onEdit, now }: DemoAccountCardProps) => {
  const text = useTranslations("admin");
  const locale = useDateLocale();
  const day = (iso: string) => format(parseISO(iso), "d MMM", { locale });
  const recipient = account.label ? account.recipientName : null;
  const sub = [recipient, text.list.createdOn(day(account.createdAt))].filter(Boolean).join(" · ");

  const state =
    account.status === DEMO_STATUS.pending
      ? text.list.pendingLine
      : account.status === DEMO_STATUS.expired && account.deletesAt
        ? text.list.endedAutoLine(day(account.deletesAt))
        : account.status === DEMO_STATUS.deleted && account.deletedAt
          ? text.list.endedManualLine(day(account.deletedAt))
          : null;

  return (
    <GlowCard className="flex flex-col gap-3 px-4 py-4">
      <div className="flex flex-col gap-0.5">
        <div className="flex items-center justify-between gap-3">
          <span className="flex min-w-0 items-center gap-2">
            <UnreadDot unread={account.unread} />
            <span className="truncate text-base font-medium text-ink">{name}</span>
          </span>
          <DemoStatusBadge status={account.status} />
        </div>
        <span className="truncate text-xs text-ink-4">{sub}</span>
      </div>

      {account.status === DEMO_STATUS.active && account.firstUsedAt && account.deletesAt ? (
        <div className="flex flex-col gap-2">
          <p className="text-xs text-ink-3">
            {text.list.activeLine(day(account.firstUsedAt))}{" "}
            <b className="num font-medium text-ink">
              {formatTimeLeft(parseISO(account.deletesAt), now, text.duration)}
            </b>
          </p>
          <MeterBar
            value={remainingPercent(account, now)}
            height={4}
          />
        </div>
      ) : (
        state && <p className="text-xs text-ink-3">{state}</p>
      )}

      <DemoQuotaChips
        quotas={account.quotas}
        dimmed={account.status === DEMO_STATUS.pending}
      />

      <div className="flex items-center justify-between gap-3 border-t border-line-soft pt-3">
        <Link
          href={ADMIN_PATHS.activity(account.id)}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          <Activity />
          {text.list.activity}
        </Link>
        <DemoAccountActions
          account={account}
          name={name}
          onEdit={onEdit}
          withCopyIcons
          withActivity={false}
        />
      </div>
    </GlowCard>
  );
};

export default DemoAccountCard;
