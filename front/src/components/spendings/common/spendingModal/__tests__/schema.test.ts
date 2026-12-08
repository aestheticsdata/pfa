import { makeSpendingSchema } from "@components/spendings/common/spendingModal/schema";
import { SPENDING_MODAL_MODE } from "@components/spendings/config/constants";
import { fr } from "@text/index";
import { describe, expect, it } from "vitest";

import type { SpendingModalMode } from "@components/spendings/interfaces/spendingGroupTypes";

const validation = fr.spendings.modal.validation;
const schemaFor = (mode: SpendingModalMode = SPENDING_MODAL_MODE.single) =>
  makeSpendingSchema(validation, fr.common.validation, mode);

describe("makeSpendingSchema — spendingLabel", () => {
  it.each([
    SPENDING_MODAL_MODE.single,
    SPENDING_MODAL_MODE.group,
  ])("refuses a label made only of spaces (%s)", (mode) => {
    const result = schemaFor(mode).safeParse({ spendingLabel: "   ", spendingAmount: "12" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]).toMatchObject({ path: ["spendingLabel"], message: validation.labelRequired });
  });

  it("trims the surrounding spaces", () => {
    const result = schemaFor().safeParse({ spendingLabel: "  Lunch ", spendingAmount: "12" });
    expect(result.success).toBe(true);
    expect(result.data?.spendingLabel).toBe("Lunch");
  });
});
