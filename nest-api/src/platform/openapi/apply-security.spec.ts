import type { OpenAPIObject } from "@nestjs/swagger";
import { applySecurity, securityFor } from "./apply-security";
import type { OpenApiGuard } from "./interfaces/openapiTypes";
import { OPENAPI_GUARD, OPENAPI_SECURITY } from "./openapi.constants";

const SESSION = { [OPENAPI_SECURITY.session]: [] };
const SESSION_AND_CSRF = { [OPENAPI_SECURITY.session]: [], [OPENAPI_SECURITY.csrf]: [] };
const BOTH: OpenApiGuard[] = [OPENAPI_GUARD.session, OPENAPI_GUARD.csrf];

const doc = (paths: Record<string, unknown>) =>
  ({ openapi: "3.0.0", info: { title: "t", version: "1" }, paths }) as unknown as OpenAPIObject;

/** PFA-314: the document says what `SessionAuthGuard` and `CsrfGuard` actually ask for. */
describe("securityFor", () => {
  it("asks for the session on a read, even under CsrfGuard", () => {
    expect(securityFor(BOTH, "get")).toEqual([SESSION]);
    expect(securityFor([OPENAPI_GUARD.session], "get")).toEqual([SESSION]);
  });

  it("asks for the session and the CSRF token on an unsafe verb under both guards", () => {
    for (const method of ["post", "put", "patch", "delete"]) {
      expect(securityFor(BOTH, method)).toEqual([SESSION_AND_CSRF]);
    }
  });

  it("asks for the session alone when CsrfGuard is not there", () => {
    expect(securityFor([OPENAPI_GUARD.session], "post")).toEqual([SESSION]);
  });

  it("CsrfGuard alone (logout): the token with a session, nothing without", () => {
    expect(securityFor([OPENAPI_GUARD.csrf], "post")).toEqual([SESSION_AND_CSRF, {}]);
  });

  it("a route without those guards is public", () => {
    expect(securityFor([], "post")).toEqual([]);
    expect(securityFor([], "get")).toEqual([]);
  });
});

describe("applySecurity", () => {
  it("sets every operation's security from its guards, by operationId", () => {
    const routes = new Map<string, readonly OpenApiGuard[]>([
      ["SpendingsController_list", BOTH],
      ["SpendingsController_create", BOTH],
      ["UsersController_signIn", []],
    ]);
    const out = applySecurity(
      doc({
        "/api/spendings": {
          get: { operationId: "SpendingsController_list", responses: {} },
          post: { operationId: "SpendingsController_create", responses: {} },
          parameters: [],
        },
        "/api/users": { post: { operationId: "UsersController_signIn", responses: {} } },
      }),
      routes,
    );
    expect(out.paths["/api/spendings"]?.get?.security).toEqual([SESSION]);
    expect(out.paths["/api/spendings"]?.post?.security).toEqual([SESSION_AND_CSRF]);
    expect(out.paths["/api/users"]?.post?.security).toEqual([]);
  });

  it("refuses to guess the security of an operation it has no guards for", () => {
    const unknown = doc({ "/api/x": { get: { operationId: "custom", responses: {} } } });
    expect(() => applySecurity(unknown, new Map())).toThrow(/custom/);
  });
});
