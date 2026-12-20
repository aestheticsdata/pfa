"use client";

import { ADMIN_PATHS, DEMO_NOTICE } from "@components/admin/config/demoActivity";
import { summaryParts } from "@components/admin/helpers/activityDisplay";
import useDateLocale from "@i18n/useDateLocale";
import useTranslations from "@i18n/useTranslations";
import { cn } from "@lib/utils";
import { formatDistanceToNow, parseISO } from "date-fns";
import Link from "next/link";

import type { DemoNotice } from "@src/schemas/demoActivity";

interface NoticeItemProps {
  notice: DemoNotice;
  /** Marks it read; the link then opens the account's activity. */
  onOpen: (notice: DemoNotice) => void;
}

/** One notice (PFA-339): a dot while unread, what happened, when, and a link to the activity. */
const NoticeItem = ({ notice, onOpen }: NoticeItemProps) => {
  const text = useTranslations("adminActivity");
  const dateLocale = useDateLocale();
  const name = notice.label ?? text.notices.fallbackName(notice.number);
  const summary = summaryParts(notice.summary)
    .map((part) => text.summaryPart(part.count, part.action, part.subject))
    .join(", ");
  const message = notice.kind === DEMO_NOTICE.firstUse ? text.notices.firstUse(name) : text.notices.used(name, summary);

  return (
    <li
      className={cn("flex gap-3 border-b border-line-soft px-4.5 py-3.5 last:border-b-0", !notice.read && "bg-white/2")}
    >
      <span
        aria-hidden
        className={cn(
          "mt-1.75 size-1.5 shrink-0 rounded-full",
          notice.read ? "bg-transparent" : notice.warning ? "bg-exc" : "bg-accent-strong",
        )}
      />
      <div className="flex min-w-0 flex-col gap-1">
        <p className={cn("text-sm", notice.read ? "text-ink-3" : "text-ink")}>{message}</p>
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
          <time
            dateTime={notice.lastAt}
            className="num text-ink-4"
          >
            {formatDistanceToNow(parseISO(notice.lastAt), { addSuffix: true, locale: dateLocale })}
          </time>
          {notice.warning && !notice.read && <span className="text-exc">{text.notices.warning}</span>}
          <Link
            href={ADMIN_PATHS.activity(notice.demoAccountId)}
            onClick={() => onOpen(notice)}
            className="text-accent-strong hover:underline"
          >
            {text.notices.viewActivity}
          </Link>
        </div>
      </div>
    </li>
  );
};

export default NoticeItem;
