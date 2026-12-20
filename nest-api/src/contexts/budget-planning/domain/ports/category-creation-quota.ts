/**
 * The demo accounts' quota on new categories (PFA-338). A category is only ever born inside a
 * spending's or a recurring's save, so it is counted here rather than on a route.
 */
export abstract class CategoryCreationQuota {
  /**
   * Claims one category creation: throws when a demo account has used up its quota, does nothing
   * for any other account. Joins the open unit of work, so a creation rolled back takes it back.
   */
  abstract claim(ownerId: string): Promise<void>;
}
