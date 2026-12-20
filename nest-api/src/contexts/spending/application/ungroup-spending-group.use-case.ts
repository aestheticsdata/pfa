import { groupValues } from "@contexts/spending/application/activity-values";
import type { OwnedTarget } from "@contexts/spending/application/interfaces/spendingCommandTypes";
import { SpendingGroupRepository } from "@contexts/spending/domain/ports/spending-group.repository";
import { GroupNotFound } from "@contexts/spending/domain/spending-errors";
import { Injectable } from "@nestjs/common";
import { ACTIVITY_ACTION, ACTIVITY_SUBJECT, ActivityLog } from "@shared-kernel/activity-log";
import { UnitOfWork } from "@shared-kernel/unit-of-work";

/**
 * The lines become separate spendings again. Their stored labels already read "<group> — <detail>",
 * and they keep the group's receipt — which thereby becomes a receipt shared between them.
 */
@Injectable()
export class UngroupSpendingGroup {
  constructor(
    private readonly groups: SpendingGroupRepository,
    private readonly uow: UnitOfWork,
    private readonly activity: ActivityLog,
  ) {}

  async execute(target: OwnedTarget): Promise<{ spendingIDs: string[] }> {
    const { group, before, spendingIDs } = await this.uow.run(async () => {
      const found = await this.groups.byId(target.id, target.ownerId);
      if (!found) throw new GroupNotFound();

      const values = groupValues(found);
      const ids = found.ungroup();
      await this.groups.dissolve(found);
      return { group: found, before: values, spendingIDs: ids };
    });
    await this.activity.record({
      ownerId: target.ownerId,
      action: ACTIVITY_ACTION.ungrouped,
      subject: ACTIVITY_SUBJECT.spendingGroup,
      label: group.label,
      before,
    });
    return { spendingIDs };
  }
}
