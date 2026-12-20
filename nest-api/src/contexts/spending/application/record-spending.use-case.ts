import { randomUUID } from "node:crypto";
import { chosenCategory } from "@contexts/budget-planning/domain/category-choice";
import { spendingValues } from "@contexts/spending/application/activity-values";
import { resolveCategory } from "@contexts/spending/application/category-resolution";
import type { RecordSpendingCommand } from "@contexts/spending/application/interfaces/spendingCommandTypes";
import { CategoryLookup } from "@contexts/spending/domain/ports/category-lookup";
import { SpendingRepository } from "@contexts/spending/domain/ports/spending.repository";
import { Spending } from "@contexts/spending/domain/spending";
import { Injectable } from "@nestjs/common";
import { ACTIVITY_ACTION, ACTIVITY_SUBJECT, ActivityLog } from "@shared-kernel/activity-log";
import { CalendarDay } from "@shared-kernel/calendar-day";
import { Money } from "@shared-kernel/money";
import { UnitOfWork } from "@shared-kernel/unit-of-work";

@Injectable()
export class RecordSpending {
  // biome-ignore lint/complexity/useMaxParams: Nest injects each port as its own constructor parameter.
  constructor(
    private readonly spendings: SpendingRepository,
    private readonly categories: CategoryLookup,
    private readonly uow: UnitOfWork,
    private readonly activity: ActivityLog,
  ) {}

  /** The ID lets the front chain the receipt upload on the row it just created (PFA-5). */
  /** One transaction: a category typed in the modal is never left behind by a spending that failed. */
  async execute(command: RecordSpendingCommand): Promise<{ ID: string }> {
    const spending = await this.uow.run(async () => {
      const categoryId = await resolveCategory(chosenCategory(command.category), command.ownerId, this.categories);
      const spending = Spending.record({
        id: randomUUID(),
        ownerId: command.ownerId,
        date: CalendarDay.fromDate(new Date(command.date)),
        label: command.label,
        amount: Money.of(command.amount, command.currency),
        categoryId,
      });
      await this.spendings.add(spending);
      return spending;
    });
    await this.activity.record({
      ownerId: command.ownerId,
      action: ACTIVITY_ACTION.created,
      subject: ACTIVITY_SUBJECT.spending,
      label: spending.snapshot().label,
      after: spendingValues(spending.snapshot()),
    });
    return { ID: spending.id };
  }
}
