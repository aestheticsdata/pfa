import "./export-env";

import { NestFactory } from "@nestjs/core";
import type { OpenAPIObject } from "@nestjs/swagger";
import { AppModule } from "../../app.module";
import { GLOBAL_PREFIX, ROUTING_OPTIONS } from "../../app-options";
import { openApiDocument } from "./openapi-document";

/**
 * PFA-314 on the real module graph, as `pnpm openapi:export` builds it: a `preview` app, so no
 * MySQL and no Redis. Every operation's guards were found, and the internal routes stay out.
 */
describe("PFA's OpenAPI document", () => {
  let doc: OpenAPIObject;

  beforeAll(async () => {
    const app = await NestFactory.create(AppModule, {
      preview: true,
      logger: false,
      abortOnError: false,
      ...ROUTING_OPTIONS,
    });
    app.setGlobalPrefix(GLOBAL_PREFIX);
    doc = openApiDocument(app);
    await app.close();
  });

  it("describes every route under /api, without the scrape target or the bot back-office", () => {
    const paths = Object.keys(doc.paths);
    expect(paths.length).toBeGreaterThan(50);
    expect(paths.every((path) => path.startsWith("/api/"))).toBe(true);
    expect(paths.some((path) => path.startsWith("/api/metrics") || path.startsWith("/api/internal"))).toBe(false);
  });

  it("matches the guards: public sign-in, sign-up and health; session reads; session + CSRF writes", () => {
    expect(doc.paths["/api/users"]?.post?.security).toEqual([]);
    expect(doc.paths["/api/users/add"]?.post?.security).toEqual([]);
    expect(doc.paths["/api/health"]?.get?.security).toEqual([]);
    expect(doc.paths["/api/users/me"]?.get?.security).toEqual([{ session: [] }]);
    expect(doc.paths["/api/users/me"]?.patch?.security).toEqual([{ session: [], csrf: [] }]);
    expect(doc.paths["/api/users/logout"]?.post?.security).toEqual([{ session: [], csrf: [] }, {}]);
    expect(doc.paths["/api/spendings"]?.get?.security).toEqual([{ session: [] }]);
    expect(doc.paths["/api/spendings"]?.post?.security).toEqual([{ session: [], csrf: [] }]);
    expect(doc.paths["/api/admin/ping"]?.get?.security).toEqual([{ session: [] }]);
  });
});
