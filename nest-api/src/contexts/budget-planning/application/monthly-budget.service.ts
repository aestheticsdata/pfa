import { budgetValues, dayOf } from "@contexts/budget-planning/application/activity-values";
import type { MonthlyBudgetInput } from "@contexts/budget-planning/application/interfaces/budgetCommandTypes";
import { MonthlyBudgetNotFound } from "@contexts/budget-planning/domain/budget-errors";
import type {
  BudgetEdit,
  DashboardItem,
  OwnedRecord,
  StoredMonthlyBudget,
} from "@contexts/budget-planning/domain/interfaces/budgetPlanningTypes";
import { budgetRevision } from "@contexts/budget-planning/domain/monthly-budget";
import { MonthlyBudgetRepository } from "@contexts/budget-planning/domain/ports/monthly-budget.repository";
import { Injectable } from "@nestjs/common";
import { ACTIVITY_ACTION, ACTIVITY_SUBJECT, ActivityLog } from "@shared-kernel/activity-log";
import { UnitOfWork } from "@shared-kernel/unit-of-work";

/** A month's budget (PFA-276): the income it starts with and the ceiling not to pass. */
@Injectable()
export class MonthlyBudgetService {
  constructor(
    private readonly budgets: MonthlyBudgetRepository,
    private readonly uow: UnitOfWork,
    private readonly activity: ActivityLog,
  ) {}

  forMonth(start: string, ownerId: string): Promise<DashboardItem | null> {
    return this.budgets.forMonth(new Date(start), ownerId);
  }

  async open(input: MonthlyBudgetInput, ownerId: string): Promise<{ insertId: string; ID: string }> {
    const ID = await this.budgets.add(
      { start: new Date(input.start), end: new Date(input.end), amount: input.amount },
      ownerId,
    );
    await this.activity.record({
      ownerId,
      action: ACTIVITY_ACTION.created,
      subject: ACTIVITY_SUBJECT.monthlyBudget,
      label: null,
      after: { month: dayOf(new Date(input.start)), income: input.amount.toFixed(2), ceiling: null },
    });
    return { insertId: ID, ID };
  }

  /** The whole row back, revised or not. Read and revised in one transaction, the row locked between. */
  revise(budget: OwnedRecord, edit: BudgetEdit): Promise<StoredMonthlyBudget> {
    return this.uow.run(async () => {
      const existing = await this.budgets.byId(budget);
      if (!existing) throw new MonthlyBudgetNotFound();
      const revision = budgetRevision(edit);
      if (!revision) return existing;
      const revised = await this.budgets.revise(budget.id, revision);
      await this.activity.record({
        ownerId: budget.ownerId,
        action: ACTIVITY_ACTION.updated,
        subject: ACTIVITY_SUBJECT.monthlyBudget,
        label: null,
        before: budgetValues(existing),
        after: budgetValues(revised),
      });
      return revised;
    });
  }
}
