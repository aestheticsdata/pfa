"use client";

import { ADMIN_PATHS } from "@components/admin/config/demoActivity";
import { isNewNotice, noticeMarkOf } from "@components/admin/helpers/noticeDisplay";
import useNoticeMessage from "@components/admin/hooks/useNoticeMessage";
import { demoUnreadQuery } from "@components/admin/services/demoActivityQueries";
import useMarkNoticesRead from "@components/admin/services/useMarkNoticesRead";
import useRequestHelper from "@helpers/useRequestHelper";
import useTranslations from "@i18n/useTranslations";
import { invalidateFamilies } from "@lib/query/invalidate";
import { QUERY_KEYS } from "@lib/query/keys";
import { cn } from "@lib/utils";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { toast } from "sonner";

import type { NoticeMark } from "@components/admin/interfaces/demoActivityTypes";

/**
 * Tells the admin of a new notice while in the app (PFA-348): the badge's poll already brings the
 * newest unread one; when it is news since the last poll, a toast says what happened, with
 * « Voir l'activité ». What was unread on arrival is the baseline: no toast for it.
 */
const useNewNoticeToast = () => {
  const text = useTranslations("adminActivity");
  const { privateRequest } = useRequestHelper();
  const queryClient = useQueryClient();
  const router = useRouter();
  const messageOf = useNoticeMessage();
  const markRead = useMarkNoticesRead();
  const unread = useQuery(demoUnreadQuery(privateRequest)).data;
  const seen = useRef<NoticeMark | null>(null);

  useEffect(() => {
    if (!unread) return;
    const previous = seen.current;
    seen.current = noticeMarkOf(unread);
    const latest = unread.latest;
    if (!previous || !latest || !isNewNotice(previous, unread)) return;

    void invalidateFamilies(queryClient, [QUERY_KEYS.DEMO_NOTICES, QUERY_KEYS.DEMO_ACCOUNTS]);
    toast(messageOf(latest), {
      icon: <Bell className={cn("size-4", latest.warning ? "text-exc" : "text-accent-strong")} />,
      closeButton: true,
      action: {
        label: text.notices.viewActivity,
        onClick: () => {
          markRead.mutate([latest.id]);
          router.push(ADMIN_PATHS.activity(latest.demoAccountId));
        },
      },
    });
  }, [unread, messageOf, markRead, queryClient, router, text]);
};

export default useNewNoticeToast;
