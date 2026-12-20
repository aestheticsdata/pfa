import AccessibilityStatement from "@components/accessibility/AccessibilityStatement";
import layoutText from "@text/fr/layout";

import type { Metadata } from "next";

export const metadata: Metadata = { title: layoutText.titles.accessibility };

export default function AccessibilityPage() {
  return <AccessibilityStatement />;
}
