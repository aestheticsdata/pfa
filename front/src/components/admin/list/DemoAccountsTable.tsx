"use client";

import { DEMO_STATUS } from "@components/admin/config/demoAccounts";
import { demoDisplayName } from "@components/admin/helpers/demoAccountDisplay";
import DemoAccessLine from "@components/admin/list/DemoAccessLine";
import DemoAccountActions from "@components/admin/list/DemoAccountActions";
import DemoDeletionCell from "@components/admin/list/DemoDeletionCell";
import DemoQuotaChips from "@components/admin/list/DemoQuotaChips";
import DemoRecipientCell from "@components/admin/list/DemoRecipientCell";
import DemoStatusCell from "@components/admin/list/DemoStatusCell";
import { overlineClass } from "@components/shared/Overline";
import useDateLocale from "@i18n/useDateLocale";
import useTranslations from "@i18n/useTranslations";
import { cn } from "@lib/utils";
import { format, parseISO } from "date-fns";
import { Fragment } from "react";

import type { DemoAccount } from "@src/schemas/demoAccounts";

interface DemoAccountsTableProps {
  accounts: DemoAccount[];
  now: Date;
  onEdit: (account: DemoAccount) => void;
}

const HEAD = cn(overlineClass, "px-3 pb-3 text-left font-medium");

/** The desktop list (PFA-337, screen 01): a real table, scrolling sideways on a narrow window. */
const DemoAccountsTable = ({ accounts, now, onEdit }: DemoAccountsTableProps) => {
  const text = useTranslations("admin");
  const locale = useDateLocale();
  const { columns } = text.list;

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-270 border-collapse">
        <thead>
          <tr className="border-b border-line-soft">
            <th className={HEAD}>{columns.label}</th>
            <th className={HEAD}>{columns.created}</th>
            <th className={HEAD}>{columns.status}</th>
            <th className={HEAD}>{columns.deletion}</th>
            <th className={HEAD}>{columns.quotas}</th>
            <th className={cn(HEAD, "text-right")}>{columns.actions}</th>
          </tr>
        </thead>
        <tbody>
          {accounts.map((account) => {
            const name = demoDisplayName(account, text.list.fallbackName);
            const over = account.status === DEMO_STATUS.expired || account.status === DEMO_STATUS.deleted;
            // Dimmed once over, except the status: a deleted account's badge has to stand out.
            const dim = over && "opacity-60";
            // A live account's link, login and password, in full on a line of their own (PFA-344).
            const hasAccess = !over && Boolean(account.login);
            return (
              <Fragment key={account.id}>
                <tr className={cn("border-line-soft", hasAccess ? "border-b-0" : "border-b last:border-b-0")}>
                  <td className={cn("max-w-64 px-3 py-4 align-middle", dim)}>
                    <DemoRecipientCell
                      account={account}
                      name={name}
                    />
                  </td>
                  <td className={cn("num px-3 py-4 align-middle text-sm text-ink-2", dim)}>
                    {format(parseISO(account.createdAt), "d MMM", { locale })}
                  </td>
                  <td className="px-3 py-4 align-middle">
                    <DemoStatusCell account={account} />
                  </td>
                  <td className={cn("px-3 py-4 align-middle", dim)}>
                    <DemoDeletionCell
                      account={account}
                      now={now}
                    />
                  </td>
                  <td className={cn("px-3 py-4 align-middle", dim)}>
                    <DemoQuotaChips quotas={account.quotas} />
                  </td>
                  <td className={cn("px-3 py-4 align-middle", dim)}>
                    <DemoAccountActions
                      account={account}
                      name={name}
                      onEdit={onEdit}
                    />
                  </td>
                </tr>
                {hasAccess && (
                  <tr className="border-b border-line-soft last:border-b-0">
                    <td
                      colSpan={6}
                      className="px-3 pb-4"
                    >
                      <DemoAccessLine account={account} />
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

export default DemoAccountsTable;
