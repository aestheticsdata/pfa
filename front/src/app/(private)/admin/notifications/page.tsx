import { ROLE } from "@auth/config/roles";
import { getServerSession } from "@auth/server/getServerSession";
import AdminNotifications from "@components/admin/notifications/AdminNotifications";
import layoutText from "@text/fr/layout";
import { notFound } from "next/navigation";

import type { Metadata } from "next";

export const metadata: Metadata = { title: layoutText.titles.adminNotifications };

/** The admin's notices on a whole screen (PFA-339): admin only, the API checks again. */
export default async function AdminNotificationsPage() {
  const session = await getServerSession();
  if (session?.user.role !== ROLE.admin) notFound();

  return <AdminNotifications />;
}
