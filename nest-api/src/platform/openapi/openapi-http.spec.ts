import { CsrfGuard } from "@contexts/identity/interface/guards/csrf.guard";
import { SessionAuthGuard } from "@contexts/identity/interface/guards/session-auth.guard";
import { Controller, Get, type INestApplication, Module, Post, UseGuards } from "@nestjs/common";
import type { OpenAPIObject } from "@nestjs/swagger";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { GLOBAL_PREFIX } from "../../app-options";
import { setupOpenApi } from "./setup-openapi";

@Controller("things")
@UseGuards(SessionAuthGuard, CsrfGuard)
class ThingsController {
  @Get()
  list(): string[] {
    return [];
  }

  @Post()
  create(): void {}
}

@Controller("users")
class UsersController {
  @Post()
  signIn(): void {}

  @Post("logout")
  @UseGuards(CsrfGuard)
  logout(): void {}
}

@Module({ controllers: [ThingsController, UsersController] })
class FakeModule {}

/**
 * PFA-314 over HTTP: the document is served as JSON without a session, under `/api`, with the
 * security its guards apply — and no Swagger UI: `/api/docs` redirects to Itinera (PFA-317).
 * Stand-in controllers, so no MySQL or Redis.
 */
describe("the OpenAPI document over HTTP", () => {
  let app: INestApplication;
  const call = () => request(app.getHttpServer());

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [FakeModule] }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    app.setGlobalPrefix(GLOBAL_PREFIX);
    setupOpenApi(app);
    await app.init();
  });

  afterAll(() => app.close());

  it("serves the JSON without a session, while the guarded routes still refuse", async () => {
    const res = await call().get("/api/docs-json").expect(200).expect("content-type", /json/);
    const doc = res.body as OpenAPIObject;
    expect(doc.info.title).toBe("PFA API");
    expect(doc.components?.securitySchemes).toMatchObject({
      session: { type: "apiKey", in: "cookie", name: "pfa.sid" },
      csrf: { type: "apiKey", in: "header", name: "x-csrf-token" },
    });
    await call().get("/api/things").expect(401);
  });

  it("has no Swagger UI and no YAML: /api/docs redirects to PFA's page in Itinera", async () => {
    await call().get("/api/docs").expect(302).expect("location", "https://itinera.1991computer.com/reference/pfa");
    await call().get("/api/docs-yaml").expect(404);
  });

  it("gives each operation the security its guards apply, under the /api prefix", async () => {
    const doc = (await call().get("/api/docs-json")).body as OpenAPIObject;
    expect(Object.keys(doc.paths).every((path) => path.startsWith("/api/"))).toBe(true);
    expect(doc.paths["/api/things"]?.get?.security).toEqual([{ session: [] }]);
    expect(doc.paths["/api/things"]?.post?.security).toEqual([{ session: [], csrf: [] }]);
    expect(doc.paths["/api/users"]?.post?.security).toEqual([]);
    expect(doc.paths["/api/users/logout"]?.post?.security).toEqual([{ session: [], csrf: [] }, {}]);
  });
});
