import type { PAGE } from "@components/shared/config/pageStructure";

export type PageKey = (typeof PAGE)[keyof typeof PAGE];

export interface PageHeadingProps {
  page: PageKey;
}
