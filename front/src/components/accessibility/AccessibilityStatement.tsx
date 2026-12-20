"use client";

import AuthBrand from "@components/auth/AuthBrand";
import AuthCard from "@components/auth/AuthCard";
import { ROUTES } from "@components/shared/config/constants";
import useTranslations from "@i18n/useTranslations";
import Link from "next/link";

/** Accessibility statement (PFA-328) — public page, styled like About. */
export default function AccessibilityStatement() {
  const { about, accessibility } = useTranslations("app");
  const { sections } = accessibility;

  const SECTIONS = [sections.target, sections.exception, sections.testing, sections.contact];

  return (
    <AuthCard>
      <AuthBrand
        title={accessibility.title}
        subtitle={about.subtitle}
      />

      <div className="flex flex-col gap-4">
        {SECTIONS.map((section) => (
          <section
            key={section.heading}
            className="border-l-2 border-line pl-3"
          >
            <h2 className="text-sm font-semibold text-ink">{section.heading}</h2>
            <p className="mt-1 text-sm leading-relaxed text-ink-2">{section.body}</p>
          </section>
        ))}
      </div>

      <div className="mt-5 border-t border-white/[0.07] pt-4.5 text-center">
        <Link
          href={ROUTES.about.path}
          className="text-xs text-ink-3 transition-colors hover:text-ink"
        >
          {accessibility.backToAbout}
        </Link>
      </div>
    </AuthCard>
  );
}
