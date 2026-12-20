import { DemoLinkThrottle } from "@contexts/identity/domain/ports/demo-link-throttle";
import { MAX_SIGN_IN_FAILURES, SIGN_IN_WINDOW_SECONDS } from "@contexts/identity/infrastructure/redis-sign-in-throttle";
import { Injectable } from "@nestjs/common";
import { RedisService } from "@redis/redis.service";

/** Outside `pfa:`, the session store's keyspace, which the metrics count walks. */
const KEY_PREFIX = "pfa-demo-link-failures:";

const keyOf = (ip: string | undefined): string => `${KEY_PREFIX}${ip ?? "unknown"}`;

/**
 * Failed demo-link visits per address, in Redis (PFA-337), on the sign-in throttle's budget: a
 * handful of wrong tokens per window, against 256-bit tokens. A good visit never clears the count,
 * so a valid link in hand does not buy more guesses.
 */
@Injectable()
export class RedisDemoLinkThrottle extends DemoLinkThrottle {
  constructor(private readonly redis: RedisService) {
    super();
  }

  async retryAfter(ip: string | undefined): Promise<number | null> {
    const client = this.redis.getClient();
    const key = keyOf(ip);
    if (Number((await client.get(key)) ?? 0) < MAX_SIGN_IN_FAILURES) return null;
    const ttl = await client.ttl(key);
    return ttl > 0 ? ttl : null;
  }

  async recordFailure(ip: string | undefined): Promise<void> {
    const client = this.redis.getClient();
    const key = keyOf(ip);
    if ((await client.incr(key)) === 1) await client.expire(key, SIGN_IN_WINDOW_SECONDS);
  }
}
