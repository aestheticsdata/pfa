"use client";

import { MAIN_CONTENT_ID } from "@components/shared/config/pageStructure";
import useTranslations from "@i18n/useTranslations";

/** First tab stop of every page: jumps past the header to `main`. Off screen until focused. */
export default function SkipLink() {
  const { skipLink } = useTranslations("layout");

  return (
    <a
      href={`#${MAIN_CONTENT_ID}`}
      className="sr-only rounded-sm border border-line bg-surface-elev px-3.5 py-2 text-sm font-medium text-ink focus:not-sr-only focus:fixed! focus:top-4 focus:left-4 focus:z-50"
    >
      {skipLink}
    </a>
  );
}
