import type {
  CategoryEdit,
  ExceptionalFields,
  ExceptionalItem,
  RecurringItem,
  StoredMonthlyBudget,
} from "@contexts/budget-planning/domain/interfaces/budgetPlanningTypes";
import type { ActivityValues } from "@shared-kernel/interfaces/sharedKernelTypes";

/** A stored day as the demo activity log shows it (PFA-339): `YYYY-MM-DD`. */
export const dayOf = (date: Date): string => date.toISOString().slice(0, 10);

const decimalOf = (amount: number | string): string => Number(amount).toFixed(2);

/** A recurring charge as the log shows it; `category` is its name, `categoryId` the adapter names. */
export const recurringValues = (recurring: RecurringItem): ActivityValues => ({
  month: dayOf(recurring.dateFrom),
  label: recurring.label,
  amount: decimalOf(recurring.amount),
  category: recurring.category,
});

export const exceptionalValues = (exceptional: ExceptionalItem | ExceptionalFields): ActivityValues => ({
  date: dayOf(exceptional.date),
  label: exceptional.label,
  amount: decimalOf(exceptional.amount),
  description: exceptional.description,
  category: exceptional.categoryName,
});

export const categoryValues = (category: CategoryEdit): ActivityValues => ({
  name: category.name,
  color: category.color,
});

export const budgetValues = (budget: StoredMonthlyBudget): ActivityValues => ({
  month: dayOf(budget.dateFrom),
  income: decimalOf(budget.initialAmount),
  ceiling: budget.initialCeiling === null ? null : decimalOf(budget.initialCeiling),
});
