import { CategoryCreationQuota } from "@contexts/budget-planning/domain/ports/category-creation-quota";

/** A normal account: no quota on its categories. */
export class NoCategoryQuota extends CategoryCreationQuota {
  async claim(): Promise<void> {}
}
