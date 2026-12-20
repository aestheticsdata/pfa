import { randomUUID } from "node:crypto";
import { groupValues } from "@contexts/spending/application/activity-values";
import type { MergeSpendingsCommand } from "@contexts/spending/application/interfaces/spendingCommandTypes";
import type { GroupCandidate } from "@contexts/spending/domain/interfaces/spendingTypes";

import { SpendingGroupRepository } from "@contexts/spending/domain/ports/spending-group.repository";
import { DuplicateSpending, SpendingNotFound } from "@contexts/spending/domain/spending-errors";
import { SpendingGroup } from "@contexts/spending/domain/spending-group";
import { Injectable } from "@nestjs/common";
import { ACTIVITY_ACTION, ACTIVITY_SUBJECT, ActivityLog } from "@shared-kernel/activity-log";
import { DomainEventPublisher } from "@shared-kernel/domain-event-publisher";
import { UnitOfWork } from "@shared-kernel/unit-of-work";

@Injectable()
export class MergeSpendingsIntoGroup {
  // biome-ignore lint/complexity/useMaxParams: Nest injects each port as its own constructor parameter.
  constructor(
    private readonly groups: SpendingGroupRepository,
    private readonly events: DomainEventPublisher,
    private readonly uow: UnitOfWork,
    private readonly activity: ActivityLog,
  ) {}

  /** One transaction: the spendings are locked from the read to the commit, so no other merge takes them. */
  async execute(command: MergeSpendingsCommand): Promise<{ ID: string; invoicefile: string | null }> {
    const group = await this.uow.run(() => this.merged(command));
    await this.events.publish(group.pullEvents());
    await this.activity.record({
      ownerId: command.ownerId,
      action: ACTIVITY_ACTION.merged,
      subject: ACTIVITY_SUBJECT.spendingGroup,
      label: group.label,
      after: groupValues(group),
    });
    return { ID: group.id, invoicefile: group.receipt };
  }

  private async merged(command: MergeSpendingsCommand): Promise<SpendingGroup> {
    const ids = command.lines.map((line) => line.spendingID);
    if (new Set(ids).size !== ids.length) throw new DuplicateSpending();

    const found = new Map((await this.groups.candidates(ids, command.ownerId)).map((c) => [c.id, c]));
    if (found.size !== ids.length) throw new SpendingNotFound();

    const group = SpendingGroup.merge({
      id: randomUUID(),
      ownerId: command.ownerId,
      label: command.label,
      // In the order sent: the first receipt found is the group's.
      candidates: command.lines.map((line) => ({
        ...(found.get(line.spendingID) as GroupCandidate),
        detail: line.detail,
      })),
    });
    await this.groups.save(group);
    return group;
  }
}
