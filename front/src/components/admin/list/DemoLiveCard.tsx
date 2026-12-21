"use client";

import { DEMO_STATUS } from "@components/admin/config/demoAccounts";
import DemoAccessLine from "@components/admin/list/DemoAccessLine";
import DemoAccountActions from "@components/admin/list/DemoAccountActions";
import DemoDeletionCell from "@components/admin/list/DemoDeletionCell";
import DemoQuotaChips from "@components/admin/list/DemoQuotaChips";
import DemoStatusCell from "@components/admin/list/DemoStatusCell";
import { DEMO_LIST_GRID } from "@components/admin/list/demoListGrid";
import UnreadDot from "@components/admin/list/UnreadDot";
import useDateLocale from "@i18n/useDateLocale";
import useTranslations from "@i18n/useTranslations";
import { cn } from "@lib/utils";
import { format, parseISO } from "date-fns";
import { ExternalLink } from "lucide-react";

import type { DemoAccountRowProps } from "@components/admin/interfaces/demoAccountTypes";

interface DemoLiveCardProps extends DemoAccountRowProps {
  now: Date;
  open: boolean;
  onToggle: () => void;
}

/**
 * One live account of the desktop list (PFA-347, screen 01): a bordered card on the list's grid, its
 * access panel folding out inside it. The whole row toggles the panel — the name is the button,
 * stretched over the row; links and actions sit above it.
 */
const DemoLiveCard = ({ account, name, onEdit, now, open, onToggle }: DemoLiveCardProps) => {
  const text = useTranslations("admin");
  const locale = useDateLocale();
  const hasAccess = Boolean(account.login);
  const panelId = `demo-access-${account.id}`;
  const recipient = account.label ? account.recipientName : null;

  return (
    <article
      aria-label={name}
      className={cn(
        "overflow-hidden rounded-xl border transition-colors",
        open
          ? "border-tile-border-open bg-tile-bg-open shadow-tile-open"
          : "border-line bg-tile-bg hover:border-tile-border-hover hover:bg-tile-bg-hover",
      )}
    >
      <div className={cn(DEMO_LIST_GRID, "relative px-4.5 py-4")}>
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="flex min-w-0 items-center gap-2">
            <UnreadDot unread={account.unread} />
            {hasAccess ? (
              <button
                type="button"
                aria-expanded={open}
                aria-controls={panelId}
                onClick={onToggle}
                className="truncate text-left text-sm font-medium text-ink after:absolute after:inset-0"
              >
                {name}
              </button>
            ) : (
              <span className="truncate text-sm font-medium text-ink">{name}</span>
            )}
          </span>
          {(recipient || account.linkedinUrl) && (
            <span className="flex items-center gap-2 text-xs text-ink-3">
              {recipient && <span className="truncate">{recipient}</span>}
              {account.linkedinUrl && (
                <a
                  href={account.linkedinUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="relative inline-flex items-center gap-1 transition-colors hover:text-ink"
                >
                  {text.list.linkedin}
                  <ExternalLink className="size-3" />
                </a>
              )}
            </span>
          )}
          {account.login && <span className="num truncate text-2xs text-ink-4">{account.login}</span>}
        </div>
        <span className="num text-compact text-ink-2">{format(parseISO(account.createdAt), "d MMM", { locale })}</span>
        <DemoStatusCell account={account} />
        <DemoDeletionCell
          account={account}
          now={now}
        />
        <DemoQuotaChips
          quotas={account.quotas}
          dimmed={account.status === DEMO_STATUS.pending}
        />
        <div className="relative">
          <DemoAccountActions
            account={account}
            name={name}
            onEdit={onEdit}
          />
        </div>
      </div>
      {hasAccess && open && (
        <DemoAccessLine
          id={panelId}
          account={account}
        />
      )}
    </article>
  );
};

export default DemoLiveCard;
