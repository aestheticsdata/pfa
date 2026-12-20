import type { OwnedTarget } from "@contexts/spending/application/interfaces/spendingCommandTypes";

import { SpendingRepository } from "@contexts/spending/domain/ports/spending.repository";
import { SpendingNotFound } from "@contexts/spending/domain/spending-errors";
import { Injectable } from "@nestjs/common";
import { DomainEventPublisher } from "@shared-kernel/domain-event-publisher";
import { UnitOfWork } from "@shared-kernel/unit-of-work";

@Injectable()
export class DeleteSpending {
  constructor(
    private readonly spendings: SpendingRepository,
    private readonly events: DomainEventPublisher,
    private readonly uow: UnitOfWork,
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
    return { success: true };
  }
}
