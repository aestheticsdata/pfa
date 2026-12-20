import { QUOTA_ACTION, QUOTA_ITEM } from "@contexts/identity/domain/demo-quota";
import { DemoQuota } from "@contexts/identity/interface/decorators/demo-quota.decorator";
import { GetUserId } from "@contexts/identity/interface/decorators/get-user.decorator";
import { CsrfGuard } from "@contexts/identity/interface/guards/csrf.guard";
import { SessionAuthGuard } from "@contexts/identity/interface/guards/session-auth.guard";
import { ProductTypesService } from "@contexts/price-comparison/application/product-types.service";
import { MergeDto } from "@contexts/price-comparison/interface/dto/merge.dto";
import { ProductTypeNameDto } from "@contexts/price-comparison/interface/dto/product-type-name.dto";
import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from "@nestjs/common";

@Controller("product-types")
@UseGuards(SessionAuthGuard, CsrfGuard)
export class ProductTypesController {
  constructor(private readonly productTypes: ProductTypesService) {}

  /** The user's generic products, for the type field of each receipt line (PFA-219). */
  @Get()
  async list(@GetUserId() userID: string) {
    return this.productTypes.list(userID);
  }

  /** The types with their purchase counts and likely duplicates, to manage them (PFA-224). */
  @Get("usage")
  async usage(@GetUserId() userID: string) {
    return this.productTypes.usage(userID);
  }

  @Patch(":typeID")
  @DemoQuota({ action: QUOTA_ACTION.edit, item: QUOTA_ITEM.productType, itemParam: "typeID" })
  async rename(@Param("typeID") typeID: string, @Body() { name }: ProductTypeNameDto, @GetUserId() userID: string) {
    return this.productTypes.rename({ id: typeID, ownerId: userID }, name);
  }

  @Post(":typeID/merge")
  @DemoQuota({ action: QUOTA_ACTION.edit, item: QUOTA_ITEM.productType, itemParam: "typeID" })
  async merge(@Param("typeID") typeID: string, @Body() { targetID }: MergeDto, @GetUserId() userID: string) {
    return this.productTypes.merge(typeID, targetID, userID);
  }

  @Delete(":typeID")
  async remove(@Param("typeID") typeID: string, @GetUserId() userID: string) {
    return this.productTypes.remove({ id: typeID, ownerId: userID });
  }
}
