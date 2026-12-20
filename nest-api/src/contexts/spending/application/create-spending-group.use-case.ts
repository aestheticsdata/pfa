import { randomUUID } from "node:crypto";
import { groupValues } from "@contexts/spending/application/activity-values";
import { resolveLineCategories } from "@contexts/spending/application/group-line-categories";
import type { CreateSpendingGroupCommand } from "@contexts/spending/application/interfaces/spendingCommandTypes";
import { CategoryLookup } from "@contexts/spending/domain/ports/category-lookup";
import { SpendingGroupRepository } from "@contexts/spending/domain/ports/spending-group.repository";
import { SpendingGroup } from "@contexts/spending/domain/spending-group";
import { Injectable } from "@nestjs/common";
import { ACTIVITY_ACTION, ACTIVITY_SUBJECT, ActivityLog } from "@shared-kernel/activity-log";
import { CalendarDay } from "@shared-kernel/calendar-day";
import { UnitOfWork } from "@shared-kernel/unit-of-work";

@Injectable()
export class CreateSpendingGroup {
  // biome-ignore lint/complexity/useMaxParams: Nest injects each port as its own constructor parameter.
  constructor(
    private readonly groups: SpendingGroupRepository,
    private readonly categories: CategoryLookup,
    private readonly uow: UnitOfWork,
    private readonly activity: ActivityLog,
  ) {}

  /** The IDs let the front chain the group's receipt upload (POST /spendings/receipts). */
  async execute(command: CreateSpendingGroupCommand): Promise<{ ID: string; spendingIDs: string[] }> {
    const group = await this.uow.run(() => this.create(command));
    // After the commit: a rolled-back write is never logged.
    await this.activity.record({
      ownerId: command.ownerId,
      action: ACTIVITY_ACTION.created,
      subject: ACTIVITY_SUBJECT.spendingGroup,
      label: group.label,
      after: groupValues(group),
    });
    return { ID: group.id, spendingIDs: group.lines().map((line) => line.id) };
  }

  private async create(command: CreateSpendingGroupCommand): Promise<SpendingGroup> {
    const categoryIds = await resolveLineCategories(command.lines, command.ownerId, this.categories);
    const group = SpendingGroup.create({
      id: randomUUID(),
      ownerId: command.ownerId,
      date: CalendarDay.fromDate(new Date(command.date)),
      label: command.label,
      currency: command.currency,
      lines: command.lines.map((line, i) => ({
        id: randomUUID(),
        amount: line.amount,
        categoryId: categoryIds[i],
        detail: line.detail,
      })),
    });
    await this.groups.save(group);
    return group;
  }
}
