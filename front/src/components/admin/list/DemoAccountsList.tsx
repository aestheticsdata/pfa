"use client";

import { demoDisplayName, groupDemoAccounts } from "@components/admin/helpers/demoAccountDisplay";
import DemoEndedCard from "@components/admin/list/DemoEndedCard";
import DemoListGroup from "@components/admin/list/DemoListGroup";
import DemoLiveCard from "@components/admin/list/DemoLiveCard";
import { DEMO_LIST_GRID } from "@components/admin/list/demoListGrid";
import useStoredFlag from "@components/shared/hooks/useStoredFlag";
import { overlineClass } from "@components/shared/Overline";
import useTranslations from "@i18n/useTranslations";
import { cn } from "@lib/utils";
import { useState } from "react";

import type { DemoAccount } from "@src/schemas/demoAccounts";

/** Whether the "Ended" group is folded away, remembered across visits. */
const ENDED_COLLAPSED_KEY = "pfa:admin-demo-ended-collapsed";

interface DemoAccountsListProps {
  accounts: DemoAccount[];
  now: Date;
  onEdit: (account: DemoAccount) => void;
}

/**
 * The desktop list (PFA-347, screen 01): the column header, then one card per account in two
 * groups — in progress (full cards, one access panel open at a time, the newest at first) and ended
 * (compact, foldable). Scrolls sideways on a narrow window.
 */
const DemoAccountsList = ({ accounts, now, onEdit }: DemoAccountsListProps) => {
  const text = useTranslations("admin");
  const { columns, groups } = text.list;
  const { live, ended } = groupDemoAccounts(accounts);
  const [openId, setOpenId] = useState<string | null>(() => live.find((account) => account.login)?.id ?? null);
  const [endedCollapsed, toggleEnded] = useStoredFlag(ENDED_COLLAPSED_KEY);
  const name = (account: DemoAccount) => demoDisplayName(account, text.list.fallbackName);

  return (
    <div className="overflow-x-auto">
      <div className="min-w-280">
        <div
          className={cn(DEMO_LIST_GRID, overlineClass, "px-4.75 pb-2.5 text-ink-3")}
          aria-hidden
        >
          <span>{columns.label}</span>
          <span>{columns.created}</span>
          <span>{columns.status}</span>
          <span>{columns.deletion}</span>
          <span>{columns.quotas}</span>
          <span className="text-right">{columns.actions}</span>
        </div>

        {live.length > 0 && (
          <DemoListGroup
            title={groups.live}
            count={live.length}
            className="mt-3"
          >
            <div className="flex flex-col gap-2.5">
              {live.map((account) => (
                <DemoLiveCard
                  key={account.id}
                  account={account}
                  name={name(account)}
                  onEdit={onEdit}
                  now={now}
                  open={openId === account.id}
                  onToggle={() => setOpenId(openId === account.id ? null : account.id)}
                />
              ))}
            </div>
          </DemoListGroup>
        )}

        {ended.length > 0 && (
          <DemoListGroup
            title={groups.ended}
            count={ended.length}
            className="mt-5.5"
            fold={{ collapsed: endedCollapsed, onToggle: toggleEnded, hide: groups.hide, show: groups.show }}
          >
            <div className="flex flex-col gap-2">
              {ended.map((account) => (
                <DemoEndedCard
                  key={account.id}
                  account={account}
                  name={name(account)}
                  onEdit={onEdit}
                />
              ))}
            </div>
          </DemoListGroup>
        )}
      </div>
    </div>
  );
};

export default DemoAccountsList;
