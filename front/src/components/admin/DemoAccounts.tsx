"use client";

import DemoAccountsStats from "@components/admin/DemoAccountsStats";
import DemoAccountDialog from "@components/admin/dialogs/DemoAccountDialog";
import { demoDisplayName } from "@components/admin/helpers/demoAccountDisplay";
import DemoAccountCard from "@components/admin/list/DemoAccountCard";
import DemoAccountsList from "@components/admin/list/DemoAccountsList";
import DemoAccountsSkeleton from "@components/admin/list/DemoAccountsSkeleton";
import useDemoAccounts from "@components/admin/services/useDemoAccounts";
import { CardSectionHeader } from "@components/shared/CardSectionHeader";
import { EmptyState } from "@components/shared/EmptyState";
import GlowCard from "@components/shared/GlowCard";
import useNow from "@components/shared/hooks/useNow";
import { Overline } from "@components/shared/Overline";
import { Button } from "@components/ui/button";
import useTranslations from "@i18n/useTranslations";
import { Plus, ShieldCheck } from "lucide-react";
import { useState } from "react";

import type { DemoAccount } from "@src/schemas/demoAccounts";

/** Which dialog is open: none, generate (null account) or edit (that account). */
type DialogTarget = { account: DemoAccount | null } | null;

/**
 * The admin's recruiter demo accounts (PFA-337, screens 01, 07, 10): header figures, the list —
 * grouped cards on desktop (PFA-347), stacked cards on a phone — and the generate / edit dialog.
 */
const DemoAccounts = () => {
  const text = useTranslations("admin");
  const { list } = useDemoAccounts();
  const now = useNow();
  const [dialog, setDialog] = useState<DialogTarget>(null);
  const accounts = list.data ?? [];

  const openGenerate = () => setDialog({ account: null });
  const openEdit = (account: DemoAccount) => setDialog({ account });

  const generateButton = (
    <Button
      variant="primary"
      onClick={openGenerate}
      className="w-full sm:w-auto"
    >
      <Plus />
      {text.generate}
    </Button>
  );

  const meta = list.isPending ? text.list.loading : accounts.length ? text.list.meta(accounts.length) : text.list.empty;

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex max-w-2xl flex-col gap-2">
          <Overline>{text.overline}</Overline>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">{text.title}</h1>
          <p className="text-sm text-ink-3">{text.intro}</p>
        </div>
        {generateButton}
      </header>

      {accounts.length > 0 && (
        <DemoAccountsStats
          accounts={accounts}
          now={now}
        />
      )}

      <GlowCard
        as="section"
        className="flex flex-col gap-4 px-5.5 py-5"
      >
        <CardSectionHeader
          title={text.list.title}
          meta={meta}
        />
        {list.isPending ? (
          <DemoAccountsSkeleton />
        ) : list.isError ? (
          <EmptyState role="alert">{text.list.error}</EmptyState>
        ) : accounts.length === 0 ? (
          <EmptyState className="flex flex-col items-center gap-3 py-10">
            <span className="grid size-10 place-items-center rounded-lg bg-surface-hi text-ink-3">
              <ShieldCheck className="size-4" />
            </span>
            <span className="text-sm text-ink-3">{text.list.emptyTitle}</span>
            <span className="max-w-sm text-sm text-ink-2">{text.list.emptyBody}</span>
            <span className="mt-2">{generateButton}</span>
          </EmptyState>
        ) : (
          <>
            <div className="hidden md:block">
              <DemoAccountsList
                accounts={accounts}
                now={now}
                onEdit={openEdit}
              />
            </div>
            <div className="flex flex-col gap-3 md:hidden">
              {accounts.map((account) => (
                <DemoAccountCard
                  key={account.id}
                  account={account}
                  name={demoDisplayName(account, text.list.fallbackName)}
                  onEdit={openEdit}
                  now={now}
                />
              ))}
            </div>
          </>
        )}
      </GlowCard>

      {dialog && (
        <DemoAccountDialog
          account={dialog.account}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
};

export default DemoAccounts;
