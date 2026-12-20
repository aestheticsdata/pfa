import { revisedCategory } from "@contexts/budget-planning/domain/category-choice";
import { spendingValues } from "@contexts/spending/application/activity-values";
import { resolveCategory } from "@contexts/spending/application/category-resolution";
import type { ReviseSpendingCommand } from "@contexts/spending/application/interfaces/spendingCommandTypes";
import { CategoryLookup } from "@contexts/spending/domain/ports/category-lookup";
import { SpendingRepository } from "@contexts/spending/domain/ports/spending.repository";
import { SpendingNotFound } from "@contexts/spending/domain/spending-errors";
import { Injectable } from "@nestjs/common";
import { ACTIVITY_ACTION, ACTIVITY_SUBJECT, ActivityLog } from "@shared-kernel/activity-log";
import { UnitOfWork } from "@shared-kernel/unit-of-work";

@Injectable()
export class ReviseSpending {
  // biome-ignore lint/complexity/useMaxParams: Nest injects each port as its own constructor parameter.
  constructor(
    private readonly spendings: SpendingRepository,
    private readonly categories: CategoryLookup,
    private readonly uow: UnitOfWork,
    private readonly activity: ActivityLog,
  ) {}

  /** Read, decide, write in one transaction: the spending is locked from `byId` to the commit. */
  async execute(command: ReviseSpendingCommand): Promise<{ success: boolean }> {
    const { spending, before } = await this.uow.run(async () => {
      const found = await this.spendings.byId(command.spendingId, command.ownerId);
      if (!found) throw new SpendingNotFound();

      const values = spendingValues(found.snapshot());
      const choice = revisedCategory(command.category, found.categoryId);
      const categoryId = await resolveCategory(choice, command.ownerId, this.categories);
      found.revise({ label: command.label, amount: command.amount, categoryId });
      await this.spendings.save(found);
      return { spending: found, before: values };
    });
    // After the commit: a rolled-back write is never logged.
    await this.activity.record({
      ownerId: command.ownerId,
      action: ACTIVITY_ACTION.updated,
      subject: ACTIVITY_SUBJECT.spending,
      label: spending.snapshot().label,
      before,
      after: spendingValues(spending.snapshot()),
    });
    return { success: true };
  }
}
