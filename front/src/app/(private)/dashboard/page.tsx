import Dashboard from "@components/dashboard/Dashboard";
import { PAGE } from "@components/shared/config/pageStructure";
import PageHeading from "@components/shared/pageStructure/PageHeading";
import layoutText from "@text/fr/layout";

import type { Metadata } from "next";

export const metadata: Metadata = { title: layoutText.titles.dashboard };

export default function DashboardPage() {
  return (
    <>
      <PageHeading page={PAGE.dashboard} />
      <Dashboard />
    </>
  );
}
