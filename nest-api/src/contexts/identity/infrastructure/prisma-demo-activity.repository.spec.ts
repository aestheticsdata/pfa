import { withCategoryName } from "@contexts/identity/infrastructure/prisma-demo-activity.repository";

/** PFA-339 — the log keeps a category by its name: an ID means nothing to the admin. */
describe("withCategoryName", () => {
  it("swaps a categoryId for the category's name, and leaves other values alone", () => {
    const names = new Map([["c1", "Food"]]);
    expect(withCategoryName({ label: "Lunch", categoryId: "c1" }, names)).toEqual({ label: "Lunch", category: "Food" });
    expect(withCategoryName({ categoryId: null }, names)).toEqual({ category: null });
    expect(withCategoryName({ label: "x" }, names)).toEqual({ label: "x" });
    expect(withCategoryName(null, names)).toBeNull();
  });
});
