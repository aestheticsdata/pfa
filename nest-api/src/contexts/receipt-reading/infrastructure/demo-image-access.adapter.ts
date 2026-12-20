import { DemoActivityService } from "@contexts/identity/application/demo-activity.service";
import { DemoImageAccess } from "@contexts/receipt-reading/domain/ports/demo-image-access";
import { Injectable } from "@nestjs/common";

/** The demo activity log, through identity's own service (PFA-339): an anti-corruption layer. */
@Injectable()
export class DemoActivityImageAccess extends DemoImageAccess {
  constructor(private readonly activity: DemoActivityService) {
    super();
  }

  ownerOf(demoAccountId: string, file: string): Promise<string | null> {
    return this.activity.imageOwner(demoAccountId, file);
  }
}
