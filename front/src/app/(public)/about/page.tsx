import About from "@components/about/About";
import layoutText from "@text/fr/layout";

import type { Metadata } from "next";

export const metadata: Metadata = { title: layoutText.titles.about };

export default function AboutPage() {
  return <About />;
}
