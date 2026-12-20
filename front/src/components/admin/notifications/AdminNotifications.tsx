"use client";

import NoticeList from "@components/admin/notifications/NoticeList";
import NoticesHeader from "@components/admin/notifications/NoticesHeader";
import { ROUTES } from "@components/shared/config/constants";
import GlowCard from "@components/shared/GlowCard";
import { iconButtonVariants } from "@components/shared/IconButton";
import useTranslations from "@i18n/useTranslations";
import { cn } from "@lib/utils";
import { ChevronLeft } from "lucide-react";
import Link from "next/link";

/** The notices on a whole screen (PFA-339, screen 12): where the bell leads on a phone. */
const AdminNotifications = () => {
  const text = useTranslations("adminActivity");
  return (
    <GlowCard
      as="section"
      className="overflow-hidden p-0"
    >
      <NoticesHeader
        markAllLabel={text.notices.markAllReadShort}
        leading={
          <Link
            href={ROUTES.admin.path}
            aria-label={text.notices.back}
            className={cn(iconButtonVariants({ variant: "ghost", size: 8 }))}
          >
            <ChevronLeft />
          </Link>
        }
      />
      <NoticeList />
    </GlowCard>
  );
};

export default AdminNotifications;
