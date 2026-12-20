import type { SpendingState } from "@contexts/spending/domain/interfaces/spendingTypes";
import type { SpendingGroup } from "@contexts/spending/domain/spending-group";
import type { ActivityValues } from "@shared-kernel/interfaces/sharedKernelTypes";

const CENTS_PER_UNIT = 100;

/** A spending as the demo activity log shows it (PFA-339): what its edit modal shows. */
export const spendingValues = (spending: Readonly<SpendingState>): ActivityValues => ({
  date: spending.date.iso,
  label: spending.label,
  amount: spending.amount.toDecimalString(),
  categoryId: spending.categoryId,
});

/** A group as the log shows it: its total, whatever currency each merged line kept. */
export function groupValues(group: SpendingGroup): ActivityValues {
  const lines = group.lines();
  const cents = lines.reduce((total, line) => total + line.amount.cents, 0);
  return {
    date: group.date.iso,
    label: group.label,
    amount: (cents / CENTS_PER_UNIT).toFixed(2),
    lines: lines.length,
  };
}
