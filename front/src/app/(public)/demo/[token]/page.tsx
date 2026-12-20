import DemoSignIn from "@components/demo/DemoSignIn";
import layoutText from "@text/fr/layout";

import type { Metadata } from "next";

export const metadata: Metadata = { title: layoutText.titles.demo, robots: { index: false, follow: false } };

interface DemoPageProps {
  params: Promise<{ token: string }>;
}

/** A recruiter's demo link (PFA-337): public, it signs the visitor into that demo account. */
export default async function DemoPage({ params }: DemoPageProps) {
  const { token } = await params;
  return <DemoSignIn token={token} />;
}
