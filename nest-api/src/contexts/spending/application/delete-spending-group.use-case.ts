import type { OwnedTarget } from "@contexts/spending/application/interfaces/spendingCommandTypes";

import { SpendingGroupRepository } from "@contexts/spending/domain/ports/spending-group.repository";
import { GroupNotFound } from "@contexts/spending/domain/spending-errors";
import { Injectable } from "@nestjs/common";
import { DomainEventPublisher } from "@shared-kernel/domain-event-publisher";
import { UnitOfWork } from "@shared-kernel/unit-of-work";

@Injectable()
export class DeleteSpendingGroup {
  constructor(
    private readonly groups: SpendingGroupRepository,
    private readonly events: DomainEventPublisher,
    private readonly uow: UnitOfWork,
  ) {}

  async execute(target: OwnedTarget): Promise<{ success: boolean }> {
    const group = await this.uow.run(async () => {
      const found = await this.groups.byId(target.id, target.ownerId);
      if (!found) throw new GroupNotFound();
      found.discard();
      await this.groups.remove(found);
      return found;
    });
    await this.events.publish(group.pullEvents());
    return { success: true };
  }
}
