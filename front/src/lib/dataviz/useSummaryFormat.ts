"use client";

import useFormat from "@i18n/useFormat";
import useTranslations from "@i18n/useTranslations";

import type { SummaryFormat } from "@lib/dataviz/interfaces/chartSummaryTypes";

/** The chart-summary copy and number formatters of the active locale (PFA-326). */
const useSummaryFormat = (): SummaryFormat => {
  const { euro0, pct1 } = useFormat();
  const text = useTranslations("chartSummary");
  return { text, amount: euro0, pct: pct1 };
};

export default useSummaryFormat;
