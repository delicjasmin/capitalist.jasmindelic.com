import { getRedisClient } from "./client";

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

  const cached = await redis.get(`${SESSION_PREFIX}${token}`);
  return cached ? (JSON.parse(cached) as T) : null;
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

  await redis.set(`${SESSION_PREFIX}${token}`, JSON.stringify(session), {
    EX: ttlSeconds,
  });
}

export async function invalidateCachedSession(token: string): Promise<void> {
  const redis = await getRedisClient();

  if (!redis) {
    return;
  }

  await redis.del(`${SESSION_PREFIX}${token}`);
}
