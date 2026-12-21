"use client";

import { ADMIN_PATHS } from "@components/admin/config/demoActivity";
import useNewNoticeToast from "@components/admin/hooks/useNewNoticeToast";
import NoticeList from "@components/admin/notifications/NoticeList";
import NoticesHeader from "@components/admin/notifications/NoticesHeader";
import { demoUnreadQuery } from "@components/admin/services/demoActivityQueries";
import { ROUTES } from "@components/shared/config/constants";
import { IconButton, iconButtonVariants } from "@components/shared/IconButton";
import { Popover, PopoverContent, PopoverTrigger } from "@components/ui/popover";
import useRequestHelper from "@helpers/useRequestHelper";
import useTranslations from "@i18n/useTranslations";
import { cn } from "@lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

/**
 * The admin's bell (PFA-339, screens 04 and 12): a popover of the notices from a tablet up, the
 * full-screen list on a phone. A dot while something is unread, in the exc look when it is to review.
 * Mounted once, for the admin only: it also toasts a new notice while the admin is in the app (PFA-348).
 */
const NotificationsButton = () => {
  const text = useTranslations("adminActivity");
  const { privateRequest } = useRequestHelper();
  const unread = useQuery(demoUnreadQuery(privateRequest)).data;
  const [open, setOpen] = useState(false);
  useNewNoticeToast();
  const label = unread?.count ? `${text.notices.open} — ${text.nav.unread(unread.count)}` : text.notices.open;

  const dot = unread?.count ? (
    <span
      aria-hidden
      className={cn("absolute top-1.5 right-1.5 size-1.5 rounded-full", unread.warning ? "bg-exc" : "bg-accent-strong")}
    />
  ) : null;

  return (
    <>
      <Link
        href={ADMIN_PATHS.notifications}
        aria-label={label}
        className={cn(iconButtonVariants({ size: 9 }), "relative sm:hidden")}
      >
        <Bell />
        {dot}
      </Link>
      <Popover
        open={open}
        onOpenChange={setOpen}
      >
        <PopoverTrigger asChild>
          <IconButton
            size={9}
            aria-label={label}
            className="relative hidden sm:grid"
          >
            <Bell />
            {dot}
          </IconButton>
        </PopoverTrigger>
        <PopoverContent
          align="end"
          className="w-105 border-line bg-surface-elev p-0 shadow-popover"
        >
          <NoticesHeader markAllLabel={text.notices.markAllRead} />
          <div className="max-h-105 overflow-y-auto">
            <NoticeList onNavigate={() => setOpen(false)} />
          </div>
          <Link
            href={ROUTES.admin.path}
            onClick={() => setOpen(false)}
            className="block border-t border-line-soft px-4.5 py-3 text-center text-sm text-accent-strong hover:underline"
          >
            {text.notices.viewAll}
          </Link>
        </PopoverContent>
      </Popover>
    </>
  );
};

export default NotificationsButton;
