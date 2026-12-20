import { PAGE } from "@components/shared/config/pageStructure";
import PageHeading from "@components/shared/pageStructure/PageHeading";
import Statistics from "@components/statistics/Statistics";
import layoutText from "@text/fr/layout";

import type { Metadata } from "next";

export const metadata: Metadata = { title: layoutText.titles.statistics };

export default function StatisticsPage() {
  return (
    <>
      <PageHeading page={PAGE.statistics} />
      <Statistics />
    </>
  );
}
