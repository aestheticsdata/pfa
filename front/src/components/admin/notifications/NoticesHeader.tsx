"use client";

import { demoUnreadQuery } from "@components/admin/services/demoActivityQueries";
import useDemoNotices from "@components/admin/services/useDemoNotices";
import { Badge } from "@components/ui/badge";
import useRequestHelper from "@helpers/useRequestHelper";
import useTranslations from "@i18n/useTranslations";
import { useQuery } from "@tanstack/react-query";

import type { ReactNode } from "react";

interface NoticesHeaderProps {
  /** Before the title: a back link on the full-screen list. */
  leading?: ReactNode;
  /** The mark-all button's words: shorter on a phone. */
  markAllLabel: string;
}

/** The notices' title, how many are unread, and marking them all read (PFA-339). */
const NoticesHeader = ({ leading, markAllLabel }: NoticesHeaderProps) => {
  const text = useTranslations("adminActivity");
  const { privateRequest } = useRequestHelper();
  const unread = useQuery(demoUnreadQuery(privateRequest)).data?.count ?? 0;
  const { markRead } = useDemoNotices();

  return (
    <div className="flex items-center gap-2.5 border-b border-line-soft px-4.5 py-3.5">
      {leading}
      <h2 className="text-base font-semibold text-ink">{text.notices.title}</h2>
      {unread > 0 && (
        <Badge
          variant="outline"
          className="num border-transparent bg-accent-bg text-accent-strong"
        >
          {text.notices.unread(unread)}
        </Badge>
      )}
      <button
        type="button"
        onClick={() => markRead.mutate(null)}
        disabled={unread === 0 || markRead.isPending}
        className="ml-auto text-sm text-ink-2 transition-colors hover:text-ink disabled:text-ink-4"
      >
        {markAllLabel}
      </button>
    </div>
  );
};

export default NoticesHeader;
