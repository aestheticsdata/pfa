import { randomUUID } from "node:crypto";
import { BulkReadLock } from "@contexts/receipt-reading/domain/ports/bulk-read-lock";
import { Injectable } from "@nestjs/common";
import { RedisService } from "@redis/redis.service";

const KEY_PREFIX = "pfa-bulk-read:";

/**
 * Longer than any single receipt read, renewed before each one: a process that dies mid-queue
 * frees the role on its own, and the next status poll — on any worker — starts reading again.
 */
const TTL_MS = 5 * 60 * 1000;

/** Deletes or extends the key only while it still holds this process's token, in one step. */
const RELEASE_SCRIPT = 'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) end return 0';
const RENEW_SCRIPT =
  'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("pexpire", KEYS[1], ARGV[2]) end return 0';

/** The bulk reader's role in Redis, shared by every API process (PFA-312). */
@Injectable()
export class RedisBulkReadLock extends BulkReadLock {
  /** Which process holds a key: a worker never releases or extends another one's role. */
  private readonly token = randomUUID();

  constructor(private readonly redis: RedisService) {
    super();
  }

  async acquire(ownerId: string): Promise<boolean> {
    const taken = await this.redis.getClient().set(KEY_PREFIX + ownerId, this.token, { NX: true, PX: TTL_MS });
    return taken === "OK";
  }

  async renew(ownerId: string): Promise<void> {
    await this.redis
      .getClient()
      .eval(RENEW_SCRIPT, { keys: [KEY_PREFIX + ownerId], arguments: [this.token, String(TTL_MS)] });
  }

  async release(ownerId: string): Promise<void> {
    await this.redis.getClient().eval(RELEASE_SCRIPT, { keys: [KEY_PREFIX + ownerId], arguments: [this.token] });
  }
}
