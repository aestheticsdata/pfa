"use client";

import ActivityGallery from "@components/admin/activity/ActivityGallery";
import ActivityStats from "@components/admin/activity/ActivityStats";
import ActivityTimeline from "@components/admin/activity/ActivityTimeline";
import { DEMO_STATUS } from "@components/admin/config/demoAccounts";
import { demoDisplayName } from "@components/admin/helpers/demoAccountDisplay";
import useCopyToClipboard from "@components/admin/hooks/useCopyToClipboard";
import DeleteDemoAccountButton from "@components/admin/list/DeleteDemoAccountButton";
import DemoStatusBadge from "@components/admin/list/DemoStatusBadge";
import { demoActivityQuery } from "@components/admin/services/demoActivityQueries";
import useDemoAccounts from "@components/admin/services/useDemoAccounts";
import { ROUTES } from "@components/shared/config/constants";
import { EmptyState } from "@components/shared/EmptyState";
import useNow from "@components/shared/hooks/useNow";
import { IconButton } from "@components/shared/IconButton";
import { Button } from "@components/ui/button";
import { Skeleton } from "@components/ui/skeleton";
import useRequestHelper from "@helpers/useRequestHelper";
import useDateLocale from "@i18n/useDateLocale";
import useTranslations from "@i18n/useTranslations";
import { useQuery } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { ChevronLeft, Copy } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";

interface DemoActivityProps {
  accountId: string;
}

/**
 * One demo account's activity (PFA-339, screens 05 and 11): what the visitor did, field by field,
 * and the images it sent, for the admin to decide whether to delete the account.
 */
const DemoActivity = ({ accountId }: DemoActivityProps) => {
  const text = useTranslations("adminActivity");
  const adminText = useTranslations("admin");
  const dateLocale = useDateLocale();
  const { privateRequest } = useRequestHelper();
  const query = useQuery(demoActivityQuery(privateRequest, accountId));
  const { fetchLink } = useDemoAccounts();
  const copy = useCopyToClipboard();
  const now = useNow();

  const back = (
    <Link
      href={ROUTES.admin.path}
      className="inline-flex items-center gap-1 self-start text-sm text-ink-3 transition-colors hover:text-ink"
    >
      <ChevronLeft className="size-4" />
      {text.activity.back}
    </Link>
  );

  if (query.isPending) {
    return (
      <div className="flex flex-col gap-5">
        {back}
        <span className="sr-only">{text.activity.loading}</span>
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }
  if (query.isError) {
    return (
      <div className="flex flex-col gap-5">
        {back}
        <EmptyState role="alert">{text.activity.error}</EmptyState>
      </div>
    );
  }

  const { account, entries, images } = query.data;
  const name = demoDisplayName(account, adminText.list.fallbackName);
  const usable = account.status === DEMO_STATUS.pending || account.status === DEMO_STATUS.active;
  const day = (iso: string) => format(parseISO(iso), "d MMM yyyy, HH:mm", { locale: dateLocale });
  const subtitle = [
    account.recipientName,
    text.activity.subtitle.created(format(parseISO(account.createdAt), "d MMM yyyy", { locale: dateLocale })),
    account.firstUsedAt ? text.activity.subtitle.firstUse(day(account.firstUsedAt)) : text.activity.subtitle.unused,
  ]
    .filter(Boolean)
    .join(" · ");

  const copyLink = async () => {
    try {
      await copy(await fetchLink(account.id), adminText.toasts.linkCopied);
    } catch {
      toast.error(adminText.toasts.linkUnavailable);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {back}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="min-w-0 flex-1 text-2xl font-semibold tracking-tight text-ink sm:flex-none">{name}</h1>
            <DemoStatusBadge status={account.status} />
            {usable && (
              <IconButton
                size={8}
                variant="ghost"
                title={text.activity.copyLink}
                onClick={copyLink}
                className="sm:hidden"
              >
                <Copy />
              </IconButton>
            )}
          </div>
          <p className="text-sm text-ink-3">{subtitle}</p>
        </div>
        {usable && (
          <div className="hidden items-center gap-2.5 sm:flex">
            <Button
              variant="outline"
              onClick={copyLink}
            >
              <Copy />
              {text.activity.copyLink}
            </Button>
            <DeleteDemoAccountButton
              account={account}
              name={name}
              labelled
            />
          </div>
        )}
      </header>

      <ActivityStats
        activity={query.data}
        now={now}
      />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
        <ActivityTimeline entries={entries} />
        {/* On a phone the receipts come first (PFA-347, screen 11). */}
        <ActivityGallery
          account={account}
          images={images}
          className="max-sm:order-first"
        />
      </div>

      {usable && (
        <DeleteDemoAccountButton
          account={account}
          name={name}
          labelled
          className="self-start sm:hidden"
        />
      )}
    </div>
  );
};

export default DemoActivity;
