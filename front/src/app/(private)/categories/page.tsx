import Categories from "@components/categories/Categories";
import layoutText from "@text/fr/layout";

import type { Metadata } from "next";

export const metadata: Metadata = { title: layoutText.titles.categories };

export default function CategoriesPage() {
  return <Categories />;
}
