/**
 * Where the document is served (PFA-314): under `/api`, the prefix nginx sends to the API. JSON only:
 * no Swagger UI, Itinera reads the document like any other app's.
 */
export const OPENAPI_PATH = { json: "api/docs-json", docs: "/api/docs" } as const;

/** PFA's page in Itinera, where `/api/docs` sends a reader now that there is no Swagger UI (PFA-317). */
export const ITINERA_REFERENCE_URL = "https://itinera.1991computer.com/reference/pfa";

/** The security schemes of the document, by the names its operations point at. */
export const OPENAPI_SECURITY = { session: "session", csrf: "csrf" } as const;

/** The route guards that put a requirement on the caller. Other guards (sign-up, synthetic IP) do not. */
export const OPENAPI_GUARD = { session: "session", csrf: "csrf" } as const;
