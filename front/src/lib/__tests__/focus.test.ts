import { gridStep, stickyOffset, trapTarget } from "@lib/focus";
import { describe, expect, it } from "vitest";

describe("stickyOffset", () => {
  it("is the lowest bottom edge among the pinned bars", () => {
    expect(
      stickyOffset([
        { position: "sticky", top: 16, height: 60 },
        { position: "sticky", top: 76, height: 180 },
      ]),
    ).toBe(256);
  });

  it("ignores a bar that scrolls with the page", () => {
    expect(
      stickyOffset([
        { position: "sticky", top: 16, height: 110 },
        { position: "static", top: 0, height: 400 },
      ]),
    ).toBe(126);
  });

  it("is 0 with no pinned bar", () => {
    expect(stickyOffset([])).toBe(0);
  });
});

describe("gridStep", () => {
  it("steps one across and one row down or up", () => {
    expect(gridStep("ArrowLeft", 3)).toBe(-1);
    expect(gridStep("ArrowRight", 3)).toBe(1);
    expect(gridStep("ArrowUp", 3)).toBe(-3);
    expect(gridStep("ArrowDown", 7)).toBe(7);
  });

  it("is null for any other key", () => {
    expect(gridStep("Enter", 3)).toBeNull();
  });
});

describe("trapTarget", () => {
  const items = ["close", "link", "logout"];

  it("wraps from the last item to the first, and back with Shift", () => {
    expect(trapTarget(items, "logout", false)).toBe("close");
    expect(trapTarget(items, "close", true)).toBe("logout");
  });

  it("leaves a move inside the trap to the browser", () => {
    expect(trapTarget(items, "link", false)).toBeNull();
    expect(trapTarget(items, "link", true)).toBeNull();
  });

  it("pulls the focus back in from outside", () => {
    expect(trapTarget(items, "page", false)).toBe("close");
    expect(trapTarget(items, null, true)).toBe("logout");
  });

  it("has nothing to focus in an empty trap", () => {
    expect(trapTarget([], null, false)).toBeNull();
  });
});
