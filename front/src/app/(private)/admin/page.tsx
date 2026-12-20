import { ROLE } from "@auth/config/roles";
import { getServerSession } from "@auth/server/getServerSession";
import AdminPlaceholder from "@components/admin/AdminPlaceholder";
import layoutText from "@text/fr/layout";
import { notFound } from "next/navigation";

import type { Metadata } from "next";

export const metadata: Metadata = { title: layoutText.titles.admin };

/** Not even admitted to exist for anyone but the admin (PFA-336); the API checks again on every call. */
export default async function AdminPage() {
  const session = await getServerSession();
  if (session?.user.role !== ROLE.admin) notFound();

  return <AdminPlaceholder />;
}
