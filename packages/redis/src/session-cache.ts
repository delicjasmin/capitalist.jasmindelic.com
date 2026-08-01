import { getRedisClient } from "./client";
import { withRedisTimeout } from "./timeout";

const SESSION_PREFIX = "session:";
const SESSION_TTL_SECONDS = 60;

export function extractSessionToken(
  cookieHeader: string | undefined,
): string | null {
  if (!cookieHeader) {
    return null;
  }

  const match = cookieHeader.match(
    /(?:^|;\s*)better-auth\.session_token=([^;]+)/,
  );
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

export async function getCachedSession<T>(token: string): Promise<T | null> {
  const redis = await getRedisClient();

  if (!redis) {
    return null;
  }

  try {
    const cached = await withRedisTimeout(
      redis.get(`${SESSION_PREFIX}${token}`),
      { label: "session.get" },
    );
    return cached ? (JSON.parse(cached) as T) : null;
  } catch (error) {
    console.error("Redis session get failed", error);
    return null;
  }
}

export async function setCachedSession<T>(
  token: string,
  session: T,
  ttlSeconds = SESSION_TTL_SECONDS,
): Promise<void> {
  const redis = await getRedisClient();

  if (!redis) {
    return;
  }

  try {
    await withRedisTimeout(
      redis.set(`${SESSION_PREFIX}${token}`, JSON.stringify(session), {
        EX: ttlSeconds,
      }),
      { label: "session.set" },
    );
  } catch (error) {
    console.error("Redis session set failed", error);
  }
}

export async function invalidateCachedSession(token: string): Promise<void> {
  const redis = await getRedisClient();

  if (!redis) {
    return;
  }

  try {
    await withRedisTimeout(redis.del(`${SESSION_PREFIX}${token}`), {
      label: "session.del",
    });
  } catch (error) {
    console.error("Redis session invalidate failed", error);
  }
}
