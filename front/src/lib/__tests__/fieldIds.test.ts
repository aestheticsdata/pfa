import { describedByError, fieldErrorId, fieldLabelId } from "@lib/fieldIds";
import { describe, expect, it } from "vitest";

describe("fieldIds", () => {
  it("derives the label and error ids from the control id", () => {
    expect(fieldLabelId("spendingAmount")).toBe("spendingAmount-label");
    expect(fieldErrorId("spendingAmount")).toBe("spendingAmount-error");
  });

  it("points aria-describedby at the error only while one shows", () => {
    expect(describedByError("spendingAmount", "Requis")).toBe("spendingAmount-error");
    expect(describedByError("spendingAmount", undefined)).toBeUndefined();
    expect(describedByError("spendingAmount", "")).toBeUndefined();
  });
});
