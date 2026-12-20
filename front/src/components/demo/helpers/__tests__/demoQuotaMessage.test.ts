import { DEMO_QUOTA_ACTION, DEMO_QUOTA_CODE, DEMO_QUOTA_ITEM } from "@components/demo/config/demoQuota";
import {
  demoQuotaMessage,
  isDemoQuotaRefusal,
  isQuotaFull,
  quotaPercent,
} from "@components/demo/helpers/demoQuotaMessage";
import { ApiError } from "@helpers/http";
import demo from "@text/fr/demo";
import { describe, expect, it } from "vitest";

import type { DemoQuotaError } from "@src/schemas/demoAccounts";

type DemoQuotaRefusal = Omit<DemoQuotaError, "code">;

const refused = (data: unknown, status = 429) =>
  new ApiError({ status, data } as ConstructorParameters<typeof ApiError>[0]);

const reached = (refusal: DemoQuotaRefusal) =>
  refused({ message: "Demo quota reached", code: DEMO_QUOTA_CODE.reached, ...refusal });

/** PFA-338 — what a demo account is told when a quota refuses a request. */
describe("demoQuotaMessage", () => {
  it("names the image limit and keeps the spending savable (screen 09)", () => {
    expect(
      demoQuotaMessage(
        reached({ action: DEMO_QUOTA_ACTION.image, item: DEMO_QUOTA_ITEM.receipt, used: 3, max: 3 }),
        demo.quota,
      ),
    ).toEqual({
      title: "Limite d'images atteinte pour la démo : 3/3",
      description: "La dépense peut être enregistrée sans ticket.",
    });
  });

  it("names the kind of item of a creation limit (screen 08)", () => {
    expect(
      demoQuotaMessage(
        reached({ action: DEMO_QUOTA_ACTION.create, item: DEMO_QUOTA_ITEM.spending, used: 4, max: 4 }),
        demo.quota,
      )?.title,
    ).toBe("Limite de créations atteinte pour la démo (dépenses) : 4/4");
  });

  it("explains an image over the size limit", () => {
    const tooLarge = refused({ code: DEMO_QUOTA_CODE.imageTooLarge, maxBytes: 10 * 1024 * 1024 }, 400);
    expect(demoQuotaMessage(tooLarge, demo.quota)?.title).toBe("Image trop lourde pour la démo : 10 Mo maximum");
  });

  it("leaves every other error to its own message", () => {
    expect(demoQuotaMessage(refused({ message: "Too many attempts" }), demo.quota)).toBeNull();
    expect(demoQuotaMessage(new Error("network"), demo.quota)).toBeNull();
    expect(isDemoQuotaRefusal(refused({ message: "Conflict" }, 409))).toBe(false);
    expect(
      isDemoQuotaRefusal(reached({ action: DEMO_QUOTA_ACTION.edit, item: DEMO_QUOTA_ITEM.spending, used: 1, max: 1 })),
    ).toBe(true);
  });
});

describe("quota meters", () => {
  it("is full at its max, and fills in proportion", () => {
    expect(isQuotaFull({ item: DEMO_QUOTA_ITEM.receipt, used: 3, max: 3 })).toBe(true);
    expect(isQuotaFull({ item: DEMO_QUOTA_ITEM.receipt, used: 2, max: 3 })).toBe(false);
    expect(quotaPercent({ item: DEMO_QUOTA_ITEM.spending, used: 1, max: 4 })).toBe(25);
  });
});
