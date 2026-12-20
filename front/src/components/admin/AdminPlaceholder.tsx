"use client";

import GlowCard from "@components/shared/GlowCard";
import useTranslations from "@i18n/useTranslations";

/** The admin area's page (PFA-336), until the recruiter demo screens (PFA-337→340) replace it. */
export default function AdminPlaceholder() {
  const text = useTranslations("admin");

  return (
    <GlowCard className="flex flex-col gap-2 px-5 py-6">
      <h1 className="text-xl font-semibold text-ink">{text.title}</h1>
      <p className="text-sm text-ink-2">{text.placeholder}</p>
    </GlowCard>
  );
}
