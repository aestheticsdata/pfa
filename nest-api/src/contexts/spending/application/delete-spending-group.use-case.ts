import { groupValues } from "@contexts/spending/application/activity-values";
import type { OwnedTarget } from "@contexts/spending/application/interfaces/spendingCommandTypes";

import { SpendingGroupRepository } from "@contexts/spending/domain/ports/spending-group.repository";
import { GroupNotFound } from "@contexts/spending/domain/spending-errors";
import { Injectable } from "@nestjs/common";
import { ACTIVITY_ACTION, ACTIVITY_SUBJECT, ActivityLog } from "@shared-kernel/activity-log";
import { DomainEventPublisher } from "@shared-kernel/domain-event-publisher";
import { UnitOfWork } from "@shared-kernel/unit-of-work";

@Injectable()
export class DeleteSpendingGroup {
  // biome-ignore lint/complexity/useMaxParams: Nest injects each port as its own constructor parameter.
  constructor(
    private readonly groups: SpendingGroupRepository,
    private readonly events: DomainEventPublisher,
    private readonly uow: UnitOfWork,
    private readonly activity: ActivityLog,
  ) {}

  async execute(target: OwnedTarget): Promise<{ success: boolean }> {
    const { group, before } = await this.uow.run(async () => {
      const found = await this.groups.byId(target.id, target.ownerId);
      if (!found) throw new GroupNotFound();
      const values = groupValues(found);
      found.discard();
      await this.groups.remove(found);
      return { group: found, before: values };
    });
    await this.events.publish(group.pullEvents());
    await this.activity.record({
      ownerId: target.ownerId,
      action: ACTIVITY_ACTION.deleted,
      subject: ACTIVITY_SUBJECT.spendingGroup,
      label: group.label,
      before,
    });
    return { success: true };
  }
}
