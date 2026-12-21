"use client";

import { DEMO_STATUS } from "@components/admin/config/demoAccounts";
import { quotaTotal } from "@components/admin/helpers/demoAccountDisplay";
import DemoAccountActions from "@components/admin/list/DemoAccountActions";
import DemoStatusBadge from "@components/admin/list/DemoStatusBadge";
import { DEMO_LIST_GRID } from "@components/admin/list/demoListGrid";
import useDateLocale from "@i18n/useDateLocale";
import useTranslations from "@i18n/useTranslations";
import { cn } from "@lib/utils";
import { format, parseISO } from "date-fns";

import type { DemoAccountRowProps } from "@components/admin/interfaces/demoAccountTypes";

/**
 * One ended account of the desktop list (PFA-347, screen 01): a compact dashed line, muted — name
 * and recipient, the badge, when and how it ended, its final quotas in words.
 */
const DemoEndedCard = ({ account, name, onEdit }: DemoAccountRowProps) => {
  const text = useTranslations("admin");
  const locale = useDateLocale();
  const day = (iso: string) => format(parseISO(iso), "d MMM", { locale });
  const recipient = account.label ? account.recipientName : null;
  const { quotas } = text.list;

  const ended =
    account.status === DEMO_STATUS.deleted && account.deletedAt
      ? text.list.endedManually(day(account.deletedAt))
      : account.status === DEMO_STATUS.expired && account.deletesAt
        ? text.list.endedAuto(day(account.deletesAt))
        : quotas.none;

  const summary = account.quotas
    ? `${quotas.images} ${account.quotas.images.used} · ${quotas.creations} ${quotaTotal(account.quotas.creations).used}`
    : quotas.none;

  return (
    <article
      aria-label={name}
      className={cn(
        DEMO_LIST_GRID,
        "rounded-lg border border-dashed border-line px-4.5 py-2.75 transition-colors hover:border-ink-4",
      )}
    >
      <div className="flex min-w-0 items-baseline gap-2.5">
        <span className="truncate text-compact text-ink-2">{name}</span>
        {recipient && <span className="truncate text-xs text-ink-4">{recipient}</span>}
      </div>
      <span className="num text-xs text-ink-3">{day(account.createdAt)}</span>
      <DemoStatusBadge status={account.status} />
      <span className="num text-xs text-ink-3">{ended}</span>
      <span className="text-xs text-ink-4">{summary}</span>
      <DemoAccountActions
        account={account}
        name={name}
        onEdit={onEdit}
      />
    </article>
  );
};

export default DemoEndedCard;
