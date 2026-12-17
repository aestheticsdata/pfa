/**
 * Where the document is served (PFA-314): under `/api`, the prefix nginx sends to the API. JSON only:
 * no Swagger UI, Itinera reads the document like any other app's.
 */
export const OPENAPI_PATH = { json: "api/docs-json" } as const;

/** The security schemes of the document, by the names its operations point at. */
export const OPENAPI_SECURITY = { session: "session", csrf: "csrf" } as const;

/** The route guards that put a requirement on the caller. Other guards (sign-up, synthetic IP) do not. */
export const OPENAPI_GUARD = { session: "session", csrf: "csrf" } as const;
