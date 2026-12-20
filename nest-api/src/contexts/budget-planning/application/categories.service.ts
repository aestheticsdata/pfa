import { categoryValues } from "@contexts/budget-planning/application/activity-values";
import { CategoryNotFound, CategoryNotUsable } from "@contexts/budget-planning/domain/budget-errors";
import { CATEGORY_CHOICE } from "@contexts/budget-planning/domain/category-choice";
import type {
  CategoryChoice,
  CategoryEdit,
  CategoryItem,
  OwnedRecord,
  TypedCategory,
} from "@contexts/budget-planning/domain/interfaces/budgetPlanningTypes";
import { CategoryRepository } from "@contexts/budget-planning/domain/ports/category.repository";
import { CategoryCreationQuota } from "@contexts/budget-planning/domain/ports/category-creation-quota";
import { Injectable } from "@nestjs/common";
import { ACTIVITY_ACTION, ACTIVITY_SUBJECT, ActivityLog } from "@shared-kernel/activity-log";
import { UnitOfWork } from "@shared-kernel/unit-of-work";

/**
 * The categories (PFA-276). Never created on their own: a category is typed in a spending's or a
 * recurring's modal and comes into being there (PFA-38).
 */
@Injectable()
export class CategoriesService {
  // biome-ignore lint/complexity/useMaxParams: Nest injects each port as its own constructor parameter.
  constructor(
    private readonly categories: CategoryRepository,
    private readonly uow: UnitOfWork,
    private readonly creationQuota: CategoryCreationQuota,
    private readonly activity: ActivityLog,
  ) {}

  list(ownerId: string): Promise<CategoryItem[]> {
    return this.categories.list(ownerId);
  }

  isUsable(category: OwnedRecord): Promise<boolean> {
    return this.categories.isUsable(category);
  }

  /**
   * The user's category of that name, created when there is none. Read, then write on what was
   * read: one transaction, the owner's creations in single file. A creation counts against a demo
   * account's quota (PFA-338); the claim joins the transaction, so a failed creation takes it back.
   */
  findOrCreate(category: TypedCategory, ownerId: string): Promise<string> {
    return this.uow.run(async () => {
      await this.categories.serializeCreations(ownerId);
      const existing = await this.categories.findByName(category.name, ownerId);
      if (existing) return existing;
      await this.creationQuota.claim(ownerId);
      const id = await this.categories.create(category, ownerId);
      await this.activity.record({
        ownerId,
        action: ACTIVITY_ACTION.created,
        subject: ACTIVITY_SUBJECT.category,
        label: category.name,
        after: categoryValues(category),
      });
      return id;
    });
  }

  /** The category ID a choice comes to: checked, kept, or created. */
  async resolve(choice: CategoryChoice, ownerId: string): Promise<string | null> {
    switch (choice.kind) {
      case CATEGORY_CHOICE.unchanged:
        return choice.categoryId;
      case CATEGORY_CHOICE.existing:
        if (!(await this.isUsable({ id: choice.categoryId, ownerId }))) throw new CategoryNotUsable();
        return choice.categoryId;
      case CATEGORY_CHOICE.typed:
        return this.findOrCreate(choice.category, ownerId);
      case CATEGORY_CHOICE.none:
        return null;
    }
  }

  async edit(category: OwnedRecord, edit: CategoryEdit): Promise<CategoryItem[]> {
    const before = await this.ownCategory(category);
    if (!before || !(await this.categories.edit(category, edit))) throw new CategoryNotFound();
    await this.activity.record({
      ownerId: category.ownerId,
      action: ACTIVITY_ACTION.updated,
      subject: ACTIVITY_SUBJECT.category,
      label: edit.name,
      before: categoryValues(before),
      after: categoryValues(edit),
    });
    return this.categories.list(category.ownerId);
  }

  async remove(category: OwnedRecord): Promise<{ success: boolean }> {
    return this.uow.run(async () => {
      const before = await this.ownCategory(category);
      if (!before || !(await this.categories.ownedBy(category))) throw new CategoryNotFound();
      await this.categories.removeDetaching(category.id);
      await this.activity.record({
        ownerId: category.ownerId,
        action: ACTIVITY_ACTION.deleted,
        subject: ACTIVITY_SUBJECT.category,
        label: before.name,
        before: categoryValues(before),
      });
      return { success: true };
    });
  }

  private async ownCategory(category: OwnedRecord): Promise<CategoryItem | null> {
    return (await this.categories.list(category.ownerId)).find((item) => item.ID === category.id) ?? null;
  }
}
