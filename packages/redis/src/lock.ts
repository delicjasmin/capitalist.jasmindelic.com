import { randomUUID } from "node:crypto";
import { getRedisClient } from "./client";
import { withRedisTimeout } from "./timeout";

const RELEASE_LOCK_SCRIPT = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
else
  return 0
end
`;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function withRedisLock<T>(
  key: string,
  fn: () => Promise<T>,
  options?: { ttlSeconds?: number; maxAttempts?: number },
): Promise<T> {
  const redis = await getRedisClient();

  if (!redis) {
    return fn();
  }

  const ttlSeconds = options?.ttlSeconds ?? 10;
  const maxAttempts = options?.maxAttempts ?? 50;
  const token = randomUUID();

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    let acquired: string | null;

    try {
      acquired = await withRedisTimeout(
        redis.set(key, token, {
          NX: true,
          EX: ttlSeconds,
        }),
        { label: `lock.acquire:${key}` },
      );
    } catch (error) {
      console.error("Redis lock acquire failed; running without lock", error);
      return fn();
    }

    if (acquired) {
      try {
        return await fn();
      } finally {
        try {
          await withRedisTimeout(
            redis.eval(RELEASE_LOCK_SCRIPT, {
              keys: [key],
              arguments: [token],
            }),
            { label: `lock.release:${key}` },
          );
        } catch (error) {
          console.error("Redis lock release failed", error);
        }
      }
    }

    await sleep(50 + attempt * 10);
  }

  throw new Error(`Failed to acquire lock: ${key}`);
}
