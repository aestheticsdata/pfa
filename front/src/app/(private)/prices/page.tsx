import Prices from "@components/prices/Prices";
import layoutText from "@text/fr/layout";

import type { Metadata } from "next";

export const metadata: Metadata = { title: layoutText.titles.prices };

export default function PricesPage() {
  return <Prices />;
}
