import { AppConfig } from "@config/app.config";
import { env } from "@config/env";
import { SESSION_COOKIE } from "@contexts/identity/interface/session-cookie";
import { HttpMetricsMiddleware } from "@monitoring/http-metrics.middleware";
import { ValidationPipe } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import { RedisService } from "@redis/redis.service";
import { RedisStore } from "connect-redis";
import type { Application } from "express";
import session from "express-session";
import { Logger } from "nestjs-pino";
import { AppModule } from "./app.module";
import { GLOBAL_PREFIX, ROUTING_OPTIONS } from "./app-options";
import { setupOpenApi } from "./platform/openapi/setup-openapi";

const SESSION_TTL_SECONDS = 10 * 60; // 10 minutes

/** The Nest app on the port — the whole API in one process, or one worker of the cluster (PFA-312). */
export async function bootstrap(): Promise<void> {
  // bufferLogs holds Nest's startup lines until pino is attached, so the first thing written to
  // stdout is already ECS rather than Nest's coloured console format.
  const app = await NestFactory.create(AppModule, { bufferLogs: true, ...ROUTING_OPTIONS });
  app.useLogger(app.get(Logger));

  (app.getHttpAdapter().getInstance() as Application).set("trust proxy", 1);

  // On the raw Express app, ahead of everything: mounted through a consumer it would sit under
  // the global prefix and miss both a request for exactly `/api` and unmatched paths outside it,
  // so those 404s would escape the `unknown` count (IKN-2).
  const httpMetrics = app.get(HttpMetricsMiddleware);
  app.use(httpMetrics.use.bind(httpMetrics));

  const redisService = app.get<RedisService>(RedisService);
  const redisStore = new RedisStore({
    client: redisService.getClient(),
    prefix: "pfa:",
    ttl: SESSION_TTL_SECONDS,
  });

  // Cookie secure: en prod sans HTTPS, mettre COOKIE_SECURE=false dans .env
  const cookieSecure = env.cookieSecure;

  // Registered before Nest initialises, so it runs ahead of the request logger — which is what
  // lets the access line carry `user.id`.
  app.use(
    session({
      name: SESSION_COOKIE,
      store: redisStore,
      secret: env.sessionSecret,
      resave: false,
      saveUninitialized: false,
      rolling: true,
      proxy: true, // requis pour cookie Secure derrière reverse proxy
      cookie: {
        httpOnly: true,
        secure: cookieSecure,
        sameSite: "lax",
        maxAge: SESSION_TTL_SECONDS * 1000,
      },
    }),
  );

  app.useGlobalPipes(new ValidationPipe({ whitelist: true }));
  app.enableCors({
    origin: env.frontendUrl,
    credentials: true,
  });

  const configService = app.get(ConfigService);
  const appConfig = configService.getOrThrow<AppConfig>("app");

  app.setGlobalPrefix(GLOBAL_PREFIX);
  // The OpenAPI document, JSON only, public (PFA-314): after the prefix, so its paths carry `/api`.
  setupOpenApi(app);

  // The hand-rolled `console.log` access line that used to live here is gone (IKN-1). pino-http
  // replaces it with one ECS object per request, carrying the method, path, query, status code,
  // duration, client address, user agent and — when signed in — the user id.
  // Loopback only (PFA-122): everything reaches the API through nginx, so nothing outside the
  // machine should be able to talk to it — and skip nginx to forge the client address that the
  // synthetic-user allowlist relies on — even if the firewall changes one day.
  // A deploy's `pm2 reload` sends SIGINT (PFA-265): Nest stops accepting connections, lets the
  // requests in flight finish, then closes Prisma, Redis and the OCR worker. PM2's `kill_timeout`
  // (ecosystem.config.js) bounds how long it may take.
  app.enableShutdownHooks();
  await app.listen(appConfig.port, "127.0.0.1");
}
