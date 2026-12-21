import { DEMO_NOTICE } from "@components/admin/config/demoActivity";
import { summaryParts } from "@components/admin/helpers/activityDisplay";
import { deletionDateOf, deletionDayOf, filledQuotaOf } from "@components/admin/helpers/noticeDisplay";
import useDateLocale from "@i18n/useDateLocale";
import useTranslations from "@i18n/useTranslations";
import { format } from "date-fns";

import type { DemoNotice } from "@src/schemas/demoActivity";

/**
 * A notice written out (PFA-339, PFA-348), for its line in the list and for the in-app toast: a
 * first use, a burst's summary, a filled quota, or an automatic deletion ahead.
 */
const useNoticeMessage = () => {
  const text = useTranslations("adminActivity");
  const locale = useDateLocale();

  return (notice: DemoNotice): string => {
    const name = notice.label ?? text.notices.fallbackName(notice.number);
    switch (notice.kind) {
      case DEMO_NOTICE.firstUse:
        return text.notices.firstUse(name);
      case DEMO_NOTICE.quotaFull: {
        const quota = filledQuotaOf(notice.summary);
        if (quota) return text.notices.quotaFull(name, text.notices.quotas[quota.action], quota.max);
        break;
      }
      case DEMO_NOTICE.deleteSoon: {
        const deletesAt = deletionDateOf(notice.summary);
        if (!deletesAt) break;
        const when = text.notices.deletionWhen[deletionDayOf(deletesAt, new Date())];
        return text.notices.deleteSoon(
          name,
          when(format(deletesAt, "HH:mm", { locale }), format(deletesAt, "d MMM", { locale })),
        );
      }
    }
    const summary = summaryParts(notice.summary)
      .map((part) => text.summaryPart(part.count, part.action, part.subject))
      .join(", ");
    return text.notices.used(name, summary);
  };
};

export default useNoticeMessage;
