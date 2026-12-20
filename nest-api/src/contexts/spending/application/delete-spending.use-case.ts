import { spendingValues } from "@contexts/spending/application/activity-values";
import type { OwnedTarget } from "@contexts/spending/application/interfaces/spendingCommandTypes";

import { SpendingRepository } from "@contexts/spending/domain/ports/spending.repository";
import { SpendingNotFound } from "@contexts/spending/domain/spending-errors";
import { Injectable } from "@nestjs/common";
import { ACTIVITY_ACTION, ACTIVITY_SUBJECT, ActivityLog } from "@shared-kernel/activity-log";
import { DomainEventPublisher } from "@shared-kernel/domain-event-publisher";
import { UnitOfWork } from "@shared-kernel/unit-of-work";

@Injectable()
export class DeleteSpending {
  // biome-ignore lint/complexity/useMaxParams: Nest injects each port as its own constructor parameter.
  constructor(
    private readonly spendings: SpendingRepository,
    private readonly events: DomainEventPublisher,
    private readonly uow: UnitOfWork,
    private readonly activity: ActivityLog,
  ) {}

  async execute(target: OwnedTarget): Promise<{ success: boolean }> {
    const spending = await this.uow.run(async () => {
      const found = await this.spendings.byId(target.id, target.ownerId);
      if (!found) throw new SpendingNotFound();
      found.discard();
      await this.spendings.remove(found);
      return found;
    });
    // Other rows may still share the receipt (PFA-189): the receipt context lets only an orphan go.
    await this.events.publish(spending.pullEvents());
    await this.activity.record({
      ownerId: target.ownerId,
      action: ACTIVITY_ACTION.deleted,
      subject: ACTIVITY_SUBJECT.spending,
      label: spending.snapshot().label,
      before: spendingValues(spending.snapshot()),
    });
    return { success: true };
  }
}
