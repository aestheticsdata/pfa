"use client";

import useTranslations from "@i18n/useTranslations";

import type { PageHeadingProps } from "@components/shared/interfaces/pageStructureTypes";

/** The page's `h1` for screen readers, on pages whose design shows no title. */
export default function PageHeading({ page }: PageHeadingProps) {
  const { titles } = useTranslations("layout");

  return <h1 className="sr-only">{titles[page]}</h1>;
}
