import { QUOTA_ACTION, QUOTA_ITEM } from "@contexts/identity/domain/demo-quota";
import { usagesOf } from "@contexts/identity/interface/demo-quota-rules";

describe("usagesOf (PFA-338)", () => {
  it("names the edited item from the route parameter", () => {
    expect(
      usagesOf([{ action: QUOTA_ACTION.edit, item: QUOTA_ITEM.store, itemParam: "storeID" }], {
        params: { storeID: "42" },
        body: {},
      }),
    ).toEqual([{ action: QUOTA_ACTION.edit, item: QUOTA_ITEM.store, itemId: "42" }]);
  });

  it("counts a setting only when the body changes it", () => {
    const rules = [
      { action: QUOTA_ACTION.setting, item: QUOTA_ITEM.budgetAmount, whenBodyHas: "amount" },
      { action: QUOTA_ACTION.setting, item: QUOTA_ITEM.weeklyCeiling, whenBodyHas: "ceiling" },
    ];
    expect(usagesOf(rules, { params: {}, body: { ceiling: 300 } }).map((usage) => usage.item)).toEqual([
      QUOTA_ITEM.weeklyCeiling,
    ]);
    expect(usagesOf(rules, { params: {}, body: undefined })).toEqual([]);
  });

  it("leaves a creation without an item", () => {
    expect(usagesOf([{ action: QUOTA_ACTION.create, item: QUOTA_ITEM.spending }], { params: {}, body: {} })).toEqual([
      { action: QUOTA_ACTION.create, item: QUOTA_ITEM.spending, itemId: null },
    ]);
  });
});
