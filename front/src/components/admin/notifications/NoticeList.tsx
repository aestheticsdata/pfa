"use client";

import NoticeItem from "@components/admin/notifications/NoticeItem";
import useDemoNotices from "@components/admin/services/useDemoNotices";
import { EmptyState } from "@components/shared/EmptyState";
import useTranslations from "@i18n/useTranslations";

import type { DemoNotice } from "@src/schemas/demoActivity";

interface NoticeListProps {
  /** Called once a notice's link is followed: a popover closes. */
  onNavigate?: () => void;
}

/** The notices, newest burst first (PFA-339): opening one marks it read. */
const NoticeList = ({ onNavigate }: NoticeListProps) => {
  const text = useTranslations("adminActivity");
  const { list, markRead } = useDemoNotices();

  const open = (notice: DemoNotice) => {
    if (!notice.read) markRead.mutate([notice.id]);
    onNavigate?.();
  };

  if (list.isPending) return <EmptyState className="px-4.5 py-6">{text.notices.loading}</EmptyState>;
  if (list.isError) {
    return (
      <EmptyState
        role="alert"
        className="px-4.5 py-6"
      >
        {text.notices.error}
      </EmptyState>
    );
  }
  if (list.data.length === 0) return <EmptyState className="px-4.5 py-6">{text.notices.empty}</EmptyState>;

  return (
    <ul>
      {list.data.map((notice) => (
        <NoticeItem
          key={notice.id}
          notice={notice}
          onOpen={open}
        />
      ))}
    </ul>
  );
};

export default NoticeList;
