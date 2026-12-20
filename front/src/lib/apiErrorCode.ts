import { isApiError } from "@helpers/http";

/** The machine-readable `code` some API error bodies carry next to `message` (PFA-341). */
export const API_ERROR_CODE = {
  /** The API rolled a transaction back: nothing was written, and the same request may pass now. */
  transactionAborted: "TRANSACTION_ABORTED",
} as const;

const codeOf = (error: unknown) => {
  if (!isApiError(error)) return null;
  const body = error.response.data;
  return typeof body === "object" && body !== null && "code" in body ? body.code : null;
};

/** True when a request failed because the API's transaction was rolled back (a 409 with that code). */
export const isTransactionAborted = (error: unknown) => codeOf(error) === API_ERROR_CODE.transactionAborted;
