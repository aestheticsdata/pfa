import { exceptionalValues } from "@contexts/budget-planning/application/activity-values";
import type { ExceptionalInput } from "@contexts/budget-planning/application/interfaces/budgetCommandTypes";
import { ExceptionalNotFound } from "@contexts/budget-planning/domain/budget-errors";
import { yearSpan, yearsOf } from "@contexts/budget-planning/domain/exceptional-years";
import type {
  ExceptionalFields,
  ExceptionalItem,
  OwnedRecord,
} from "@contexts/budget-planning/domain/interfaces/budgetPlanningTypes";
import { ExceptionalRepository } from "@contexts/budget-planning/domain/ports/exceptional.repository";
import { Injectable } from "@nestjs/common";
import { ACTIVITY_ACTION, ACTIVITY_SUBJECT, ActivityLog } from "@shared-kernel/activity-log";

/** The fields an exceptional is written with; its category a frozen name and colour. */
const fieldsOf = (input: ExceptionalInput): ExceptionalFields => ({
  date: new Date(input.date),
  label: input.label,
  description: input.description ?? null,
  amount: input.amount,
  categoryName: input.categoryName ?? null,
  categoryColor: input.categoryColor ?? null,
});

/** Rare, large expenses (PFA-276), kept apart from the month's spendings. */
@Injectable()
export class ExceptionalsService {
  constructor(
    private readonly exceptionals: ExceptionalRepository,
    private readonly activity: ActivityLog,
  ) {}

  list(ownerId: string, year?: string): Promise<ExceptionalItem[]> {
    return this.exceptionals.list(ownerId, yearSpan(year));
  }

  async years(ownerId: string): Promise<number[]> {
    return yearsOf(await this.exceptionals.dates(ownerId));
  }

  async add(input: ExceptionalInput, ownerId: string): Promise<{ message: string; ID: string }> {
    const fields = fieldsOf(input);
    const ID = await this.exceptionals.add({ ...fields, currency: input.currency ?? null }, ownerId);
    await this.activity.record({
      ownerId,
      action: ACTIVITY_ACTION.created,
      subject: ACTIVITY_SUBJECT.exceptional,
      label: fields.label,
      after: exceptionalValues(fields),
    });
    return { message: "new exceptional added", ID };
  }

  async edit(exceptional: OwnedRecord, input: ExceptionalInput): Promise<{ success: boolean }> {
    const before = await this.exceptionals.one(exceptional);
    const fields = fieldsOf(input);
    if (!before || !(await this.exceptionals.edit(exceptional, fields))) throw new ExceptionalNotFound();
    await this.activity.record({
      ownerId: exceptional.ownerId,
      action: ACTIVITY_ACTION.updated,
      subject: ACTIVITY_SUBJECT.exceptional,
      label: fields.label,
      before: exceptionalValues(before),
      after: exceptionalValues(fields),
    });
    return { success: true };
  }

  async remove(exceptional: OwnedRecord): Promise<{ success: boolean }> {
    const before = await this.exceptionals.one(exceptional);
    if (!before || !(await this.exceptionals.remove(exceptional))) throw new ExceptionalNotFound();
    await this.activity.record({
      ownerId: exceptional.ownerId,
      action: ACTIVITY_ACTION.deleted,
      subject: ACTIVITY_SUBJECT.exceptional,
      label: before.label,
      before: exceptionalValues(before),
    });
    return { success: true };
  }
}
