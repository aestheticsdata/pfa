import { ApiError } from "@helpers/http";
import { API_ERROR_CODE, isTransactionAborted } from "@lib/apiErrorCode";
import { describe, expect, it } from "vitest";

const HTTP_CONFLICT = 409;

describe("isTransactionAborted (PFA-341)", () => {
  it("recognises the API's rolled-back transaction by its code", () => {
    const error = new ApiError({
      status: HTTP_CONFLICT,
      data: { message: "Operation not completed", code: API_ERROR_CODE.transactionAborted },
    });
    expect(isTransactionAborted(error)).toBe(true);
  });

  it("leaves any other failure to its own message", () => {
    expect(isTransactionAborted(new ApiError({ status: HTTP_CONFLICT, data: { conflictID: "s1" } }))).toBe(false);
    expect(isTransactionAborted(new ApiError({ status: 500, data: "Internal server error" }))).toBe(false);
    expect(isTransactionAborted(new ApiError({ status: 500, data: null }))).toBe(false);
    expect(isTransactionAborted(new TypeError("Network request failed"))).toBe(false);
  });
});
