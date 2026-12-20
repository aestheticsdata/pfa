import Exceptionals from "@components/exceptionals/Exceptionals";
import { PAGE } from "@components/shared/config/pageStructure";
import PageHeading from "@components/shared/pageStructure/PageHeading";
import layoutText from "@text/fr/layout";

import type { Metadata } from "next";

export const metadata: Metadata = { title: layoutText.titles.exceptionals };

export default function ExceptionalsPage() {
  return (
    <>
      <PageHeading page={PAGE.exceptionals} />
      <Exceptionals />
    </>
  );
}
