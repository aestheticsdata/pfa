import { randomUUID } from "node:crypto";
import { chosenCategory } from "@contexts/budget-planning/domain/category-choice";
import { resolveCategory } from "@contexts/spending/application/category-resolution";
import type { RecordSpendingCommand } from "@contexts/spending/application/interfaces/spendingCommandTypes";
import { CategoryLookup } from "@contexts/spending/domain/ports/category-lookup";
import { SpendingRepository } from "@contexts/spending/domain/ports/spending.repository";
import { Spending } from "@contexts/spending/domain/spending";
import { Injectable } from "@nestjs/common";
import { CalendarDay } from "@shared-kernel/calendar-day";
import { Money } from "@shared-kernel/money";
import { UnitOfWork } from "@shared-kernel/unit-of-work";

@Injectable()
export class RecordSpending {
  constructor(
    private readonly spendings: SpendingRepository,
    private readonly categories: CategoryLookup,
    private readonly uow: UnitOfWork,
  ) {}

  /** The ID lets the front chain the receipt upload on the row it just created (PFA-5). */
  /** One transaction: a category typed in the modal is never left behind by a spending that failed. */
  execute(command: RecordSpendingCommand): Promise<{ ID: string }> {
    return this.uow.run(async () => {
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
      return { ID: spending.id };
    });
  }
}
