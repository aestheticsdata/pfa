"use client";

import { useAuth } from "@auth/context/AuthContext";
import { formatTimeLeft } from "@components/admin/helpers/demoAccountDisplay";
import { demoSelfQuery } from "@components/demo/services/demoSelfQuery";
import useNow from "@components/shared/hooks/useNow";
import useRequestHelper from "@helpers/useRequestHelper";
import useDateLocale from "@i18n/useDateLocale";
import useTranslations from "@i18n/useTranslations";
import { useQuery } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { Info } from "lucide-react";

/** Mounted for demo accounts only, so the query never runs for anyone else. */
const DemoBannerContent = () => {
  const text = useTranslations("demo");
  const admin = useTranslations("admin");
  const locale = useDateLocale();
  const now = useNow();
  const { privateRequest } = useRequestHelper();
  const { data } = useQuery(demoSelfQuery(privateRequest));
  const deletesAt = data?.deletesAt ? parseISO(data.deletesAt) : null;

  return (
    <div
      role="note"
      className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 border-b border-exc/25 bg-exc-bg px-4 py-2 text-xs text-ink-2"
    >
      <Info className="size-3.5 shrink-0 text-exc" />
      <span className="font-medium text-ink">{text.banner.title}</span>
      {deletesAt ? (
        <>
          <span>
            {text.banner.deletesOn}
            <span className="num text-ink">{format(deletesAt, "d MMM yyyy", { locale })}</span>
          </span>
          <span className="num text-exc">· {text.banner.left(formatTimeLeft(deletesAt, now, admin.duration))}</span>
        </>
      ) : (
        <span>{text.banner.pending}</span>
      )}
    </div>
  );
};

/**
 * The slim, always-on banner of a recruiter demo account (PFA-337, screens 08 / 13): when its
 * data is deleted, from its own lifetime. Not dismissible.
 */
const DemoBanner = () => {
  const { user } = useAuth();
  return user?.isDemo ? <DemoBannerContent /> : null;
};

export default DemoBanner;
