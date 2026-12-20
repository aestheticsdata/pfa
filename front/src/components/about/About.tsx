"use client";

import AuthBrand from "@components/auth/AuthBrand";
import AuthCard from "@components/auth/AuthCard";
import { ROUTES } from "@components/shared/config/constants";
import useTranslations from "@i18n/useTranslations";
import Link from "next/link";

export default function About() {
  const app = useTranslations("app");
  const { about } = app;

  const LEGAL = [about.legal.host, about.legal.address, about.legal.ape, about.legal.vat];

  return (
    <AuthCard>
      <AuthBrand
        title={about.title}
        subtitle="Personal Finance Assistant"
      />

      <ul className="flex flex-col gap-2.5 text-sm text-ink-2">
        {LEGAL.map((line) => (
          <li
            key={line}
            className="border-l-2 border-line pl-3 leading-relaxed"
          >
            {line}
          </li>
        ))}
      </ul>

      <div className="mt-4 text-center">
        <Link
          href={ROUTES.accessibility.path}
          className="text-xs text-ink-3 transition-colors hover:text-ink"
        >
          {about.accessibilityLink}
        </Link>
      </div>

      <div className="mt-5 border-t border-white/[0.07] pt-4.5 text-center font-mono text-xs text-ink-4">
        pfa · 1991computer.com
      </div>
    </AuthCard>
  );
}
