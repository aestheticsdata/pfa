import { useLocale } from "@i18n/LocaleContext";
import useDateLocale from "@i18n/useDateLocale";
import useTranslations from "@i18n/useTranslations";
import { formatEuro } from "@lib/format";
import { format, parseISO } from "date-fns";

import type { ValueFormat } from "@components/admin/interfaces/demoActivityTypes";

/** How the activity log writes its values in the active locale (PFA-339). */
const useActivityFormat = (): ValueFormat => {
  const { locale } = useLocale();
  const dateLocale = useDateLocale();
  const { values } = useTranslations("adminActivity");
  return {
    locale,
    amount: (value) => `${formatEuro(value, locale)} €`,
    day: (iso) => format(parseISO(iso), "d MMM yyyy", { locale: dateLocale }),
    yes: values.yes,
    no: values.no,
  };
};

export default useActivityFormat;
