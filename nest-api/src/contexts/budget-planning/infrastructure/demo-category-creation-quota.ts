import { CategoryCreationQuota } from "@contexts/budget-planning/domain/ports/category-creation-quota";
import { DemoQuotasService } from "@contexts/identity/application/demo-quotas.service";
import { QUOTA_ACTION, QUOTA_ITEM } from "@contexts/identity/domain/demo-quota";
import { Injectable } from "@nestjs/common";

/** The identity context's demo quotas, asked for one category creation (PFA-338). */
@Injectable()
export class DemoCategoryCreationQuota extends CategoryCreationQuota {
  constructor(private readonly quotas: DemoQuotasService) {
    super();
  }

  async claim(ownerId: string): Promise<void> {
    await this.quotas.claim(ownerId, [{ action: QUOTA_ACTION.create, item: QUOTA_ITEM.category, itemId: null }]);
  }
}
