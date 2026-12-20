import { randomUUID } from "node:crypto";
import type {
  CategoryEdit,
  CategoryItem,
  OwnedRecord,
  TypedCategory,
} from "@contexts/budget-planning/domain/interfaces/budgetPlanningTypes";
import { CategoryRepository } from "@contexts/budget-planning/domain/ports/category.repository";
import { PrismaUnitOfWork } from "@db/prisma-unit-of-work";
import { Prisma } from "@generated/prisma/client";
import { Injectable } from "@nestjs/common";

/** Listed, never the whole row: a new column stays out of the response until asked for (PFA-257). */
const CATEGORY_ITEM_SELECT = { ID: true, userID: true, name: true, color: true } as const;

@Injectable()
export class PrismaCategoryRepository extends CategoryRepository {
  constructor(private readonly uow: PrismaUnitOfWork) {
    super();
  }

  private get db() {
    return this.uow.db;
  }

  list(ownerId: string): Promise<CategoryItem[]> {
    return this.db.categories.findMany({ where: { userID: ownerId }, select: CATEGORY_ITEM_SELECT });
  }

  async isUsable(category: OwnedRecord): Promise<boolean> {
    const row = await this.db.categories.findFirst({
      where: { ID: category.id, OR: [{ userID: category.ownerId }, { userID: null }] },
      select: { ID: true },
    });
    return row !== null;
  }

  async ownedBy(category: OwnedRecord): Promise<boolean> {
    const row = await this.db.categories.findFirst({
      where: { ID: category.id, userID: category.ownerId },
      select: { ID: true },
    });
    return row !== null;
  }

  /**
   * Locks the owner's `Users` row: the classic "lock the parent" move. `Categories` has no unique
   * key on (userID, name) to lock a gap on, and locking a row that does not exist yet is not a thing.
   */
  async serializeCreations(ownerId: string): Promise<void> {
    await this.uow.lock(Prisma.sql`SELECT ID FROM Users WHERE ID = ${ownerId} FOR UPDATE`);
  }

  async findByName(name: string, ownerId: string): Promise<string | null> {
    return (await this.db.categories.findFirst({ where: { userID: ownerId, name }, select: { ID: true } }))?.ID ?? null;
  }

  async create(category: TypedCategory, ownerId: string): Promise<string> {
    const ID = randomUUID();
    await this.db.categories.create({ data: { ID, userID: ownerId, name: category.name, color: category.color } });
    return ID;
  }

  async edit(category: OwnedRecord, edit: CategoryEdit): Promise<boolean> {
    const updated = await this.db.categories.updateMany({
      where: { ID: category.id, userID: category.ownerId },
      data: { name: edit.name, color: edit.color },
    });
    return updated.count > 0;
  }

  async removeDetaching(categoryId: string): Promise<void> {
    await this.uow.run(async () => {
      await this.db.spendings.updateMany({ where: { categoryID: categoryId }, data: { categoryID: null } });
      await this.db.recurrings.updateMany({ where: { categoryID: categoryId }, data: { categoryID: null } });
      await this.db.categories.delete({ where: { ID: categoryId } });
    });
  }
}
