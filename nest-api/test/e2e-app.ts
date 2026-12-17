import { SESSION_COOKIE } from "@contexts/identity/interface/session-cookie";
import { HttpMetricsMiddleware } from "@monitoring/http-metrics.middleware";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import { Test, TestingModule } from "@nestjs/testing";
import { RedisService } from "@redis/redis.service";
import { RedisStore } from "connect-redis";
import session from "express-session";
import { AppModule } from "../src/app.module";
import { GLOBAL_PREFIX, ROUTING_OPTIONS } from "../src/app-options";

const SESSION_TTL_SECONDS = 10 * 60;

/**
 * Creates a Nest app configured for e2e tests with session middleware (same as main.ts).
 * Requires Redis to be running (e.g. redis-server).
 */
export async function createE2eApp(): Promise<INestApplication> {
  const moduleFixture: TestingModule = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  const app = moduleFixture.createNestApplication(ROUTING_OPTIONS);

  // Same as main.ts: on the raw Express app, so unmatched 404s are counted too (IKN-2).
  const httpMetrics = app.get(HttpMetricsMiddleware);
  app.use(httpMetrics.use.bind(httpMetrics));

  const redisService = app.get(RedisService);
  const redisStore = new RedisStore({
    client: redisService.getClient(),
    prefix: "pfa:",
    ttl: SESSION_TTL_SECONDS,
  });

  app.use(
    session({
      name: SESSION_COOKIE,
      store: redisStore,
      secret: process.env.SESSION_SECRET ?? "e2e-test-secret",
      resave: false,
      saveUninitialized: false,
      rolling: true,
      proxy: true,
      cookie: {
        httpOnly: true,
        secure: false,
        sameSite: "lax",
        maxAge: SESSION_TTL_SECONDS * 1000,
      },
    }),
  );

  app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
  app.setGlobalPrefix(GLOBAL_PREFIX);
  await app.init();

  return app;
}
