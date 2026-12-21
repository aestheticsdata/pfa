"use client";

import useTranslations from "@i18n/useTranslations";

interface UnreadDotProps {
  unread: boolean | undefined;
}

/** The green dot before a demo account's name while a notice about it is unread (PFA-348). */
const UnreadDot = ({ unread }: UnreadDotProps) => {
  const text = useTranslations("adminActivity");
  if (!unread) return null;
  return (
    <span
      data-testid="demo-unread"
      className="size-1.5 shrink-0 rounded-full bg-accent-strong"
    >
      <span className="sr-only">{text.notices.unreadAccount}</span>
    </span>
  );
};

export default UnreadDot;
