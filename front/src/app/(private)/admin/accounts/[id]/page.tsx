import { ROLE } from "@auth/config/roles";
import { getServerSession } from "@auth/server/getServerSession";
import DemoActivity from "@components/admin/activity/DemoActivity";
import layoutText from "@text/fr/layout";
import { notFound } from "next/navigation";

import type { Metadata } from "next";

export const metadata: Metadata = { title: layoutText.titles.adminActivity };

/** One demo account's activity (PFA-339): admin only, the API checks again. */
interface DemoActivityPageProps {
  params: Promise<{ id: string }>;
}

export default async function DemoActivityPage({ params }: DemoActivityPageProps) {
  const session = await getServerSession();
  if (session?.user.role !== ROLE.admin) notFound();

  const { id } = await params;
  return <DemoActivity accountId={id} />;
}
