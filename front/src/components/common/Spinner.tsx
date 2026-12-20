"use client";

import useTranslations from "@i18n/useTranslations";
import Image from "next/image";

/** Loading wheel; named "Chargement…" for screen readers rather than the file's "spinner" (PFA-325). */
const Spinner = () => {
  const { loading } = useTranslations("common");
  return (
    <Image
      alt={loading}
      src="/assets/Wedges-3s-200px.svg"
      width={60}
      height={60}
    />
  );
};

export default Spinner;
