import { expectNoAxeViolations } from "@src/test/a11y/axe";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

describe("expectNoAxeViolations", () => {
  it("fails on a real violation", async () => {
    render(<button type="button" />);
    await expect(expectNoAxeViolations()).rejects.toThrow(/button-name/);
  });

  it("passes once the rule is listed as a known issue", async () => {
    render(<button type="button" />);
    await expectNoAxeViolations(["button-name"]);
  });
});
