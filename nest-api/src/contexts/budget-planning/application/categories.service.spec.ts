import { CategoriesService } from "@contexts/budget-planning/application/categories.service";
import type { CategoryItem, TypedCategory } from "@contexts/budget-planning/domain/interfaces/budgetPlanningTypes";
import { CategoryRepository } from "@contexts/budget-planning/domain/ports/category.repository";
import { CategoryCreationQuota } from "@contexts/budget-planning/domain/ports/category-creation-quota";
import { InlineUnitOfWork } from "@shared-kernel/testing/inline-unit-of-work";
import { RecordingActivityLog } from "@shared-kernel/testing/recording-activity-log";

class Categories extends CategoryRepository {
  async serializeCreations(): Promise<void> {}
  readonly names = new Map<string, string>([["Food", "c-food"]]);
  async list(): Promise<CategoryItem[]> {
    return [];
  }
  async isUsable(): Promise<boolean> {
    return true;
  }
  async findByName(name: string): Promise<string | null> {
    return this.names.get(name) ?? null;
  }
  async create(category: TypedCategory): Promise<string> {
    const id = `c-${category.name}`;
    this.names.set(category.name, id);
    return id;
  }
  async edit(): Promise<boolean> {
    return true;
  }
  async ownedBy(): Promise<boolean> {
    return true;
  }
  async removeDetaching(): Promise<void> {}
}

class CountingQuota extends CategoryCreationQuota {
  claims = 0;
  async claim(): Promise<void> {
    this.claims += 1;
  }
}

class UsedUpQuota extends CategoryCreationQuota {
  async claim(): Promise<void> {
    throw new Error("quota reached");
  }
}

const typed = (name: string): TypedCategory => ({ name, color: "#000000" });

/** PFA-338 — a category born in a spending's modal counts against a demo account's quota. */
describe("CategoriesService.findOrCreate", () => {
  it("claims a creation for a new category only", async () => {
    const quota = new CountingQuota();
    const service = new CategoriesService(new Categories(), new InlineUnitOfWork(), quota, new RecordingActivityLog());
    await expect(service.findOrCreate(typed("Food"), "u")).resolves.toBe("c-food");
    expect(quota.claims).toBe(0);
    await expect(service.findOrCreate(typed("Books"), "u")).resolves.toBe("c-Books");
    expect(quota.claims).toBe(1);
  });

  it("creates nothing once the quota is used up, and still finds an existing one", async () => {
    const categories = new Categories();
    const service = new CategoriesService(
      categories,
      new InlineUnitOfWork(),
      new UsedUpQuota(),
      new RecordingActivityLog(),
    );
    await expect(service.findOrCreate(typed("Books"), "u")).rejects.toThrow("quota reached");
    expect(categories.names.has("Books")).toBe(false);
    await expect(service.findOrCreate(typed("Food"), "u")).resolves.toBe("c-food");
  });
});
