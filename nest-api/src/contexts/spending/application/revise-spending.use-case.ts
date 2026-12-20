import { revisedCategory } from "@contexts/budget-planning/domain/category-choice";
import { resolveCategory } from "@contexts/spending/application/category-resolution";
import type { ReviseSpendingCommand } from "@contexts/spending/application/interfaces/spendingCommandTypes";
import { CategoryLookup } from "@contexts/spending/domain/ports/category-lookup";
import { SpendingRepository } from "@contexts/spending/domain/ports/spending.repository";
import { SpendingNotFound } from "@contexts/spending/domain/spending-errors";
import { Injectable } from "@nestjs/common";
import { UnitOfWork } from "@shared-kernel/unit-of-work";

@Injectable()
export class ReviseSpending {
  constructor(
    private readonly spendings: SpendingRepository,
    private readonly categories: CategoryLookup,
    private readonly uow: UnitOfWork,
  ) {}

  /** Read, decide, write in one transaction: the spending is locked from `byId` to the commit. */
  execute(command: ReviseSpendingCommand): Promise<{ success: boolean }> {
    return this.uow.run(async () => {
      const spending = await this.spendings.byId(command.spendingId, command.ownerId);
      if (!spending) throw new SpendingNotFound();

      const choice = revisedCategory(command.category, spending.categoryId);
      const categoryId = await resolveCategory(choice, command.ownerId, this.categories);
      spending.revise({ label: command.label, amount: command.amount, categoryId });
      await this.spendings.save(spending);
      return { success: true };
    });
  }
}
