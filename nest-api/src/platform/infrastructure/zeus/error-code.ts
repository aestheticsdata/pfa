const CODE = /^[A-Z][A-Z0-9_]{0,39}$/;
const NAME = /^[A-Za-z]{1,40}$/;

/** What an error may hold. Read as it is: `instanceof` misses the errors of another realm. */
interface ErrorParts {
  code?: unknown;
  name?: unknown;
  cause?: unknown;
}

/**
 * An error as a code that may leave the server: `ECONNREFUSED`, `TimeoutError`. Never its message,
 * which can hold an address or a value. `fetch` keeps the network's own code in `cause`.
 */
export function errorCode(error: unknown): string {
  const { code, name, cause } = partsOf(error);
  return matching(code, CODE) ?? matching(partsOf(cause).code, CODE) ?? matching(name, NAME) ?? "unknown";
}

function partsOf(error: unknown): ErrorParts {
  return typeof error === "object" && error !== null ? error : {};
}

function matching(value: unknown, pattern: RegExp): string | null {
  return typeof value === "string" && pattern.test(value) ? value : null;
}
