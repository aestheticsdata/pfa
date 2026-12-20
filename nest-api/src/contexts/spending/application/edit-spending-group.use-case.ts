import { randomUUID } from "node:crypto";
import { resolveLineCategories } from "@contexts/spending/application/group-line-categories";
import type { EditSpendingGroupCommand } from "@contexts/spending/application/interfaces/spendingCommandTypes";
import { CategoryLookup } from "@contexts/spending/domain/ports/category-lookup";

import { SpendingGroupRepository } from "@contexts/spending/domain/ports/spending-group.repository";
import { GroupNotFound } from "@contexts/spending/domain/spending-errors";
import type { SpendingGroup } from "@contexts/spending/domain/spending-group";
import { Injectable } from "@nestjs/common";
import { DomainEventPublisher } from "@shared-kernel/domain-event-publisher";
import { UnitOfWork } from "@shared-kernel/unit-of-work";

@Injectable()
export class EditSpendingGroup {
  // biome-ignore lint/complexity/useMaxParams: Nest injects each port as its own constructor parameter.
  constructor(
    private readonly groups: SpendingGroupRepository,
    private readonly categories: CategoryLookup,
    private readonly events: DomainEventPublisher,
    private readonly uow: UnitOfWork,
  ) {}

  /** Read, decide, write in one transaction: the group is locked from `byId` to the commit. */
  async execute(command: EditSpendingGroupCommand): Promise<{ success: boolean }> {
    const group = await this.uow.run(() => this.edited(command));
    await this.events.publish(group.pullEvents());
    return { success: true };
  }

  private async edited(command: EditSpendingGroupCommand): Promise<SpendingGroup> {
    const group = await this.groups.byId(command.groupId, command.ownerId);
    if (!group) throw new GroupNotFound();
    group.assertHolds(command.lines.flatMap((line) => line.ID ?? []));

    const categoryIds = await resolveLineCategories(command.lines, command.ownerId, this.categories);
    group.edit({
      label: command.label,
      lines: command.lines.map((line, i) => ({
        id: line.ID ?? randomUUID(),
        isNew: !line.ID,
        amount: line.amount,
        categoryId: categoryIds[i],
        detail: line.detail,
      })),
    });
    await this.groups.save(group);
    return group;
  }
}
