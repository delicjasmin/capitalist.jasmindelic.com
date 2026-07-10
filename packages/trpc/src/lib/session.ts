import { auth } from "@repo/auth";
import { prisma } from "@repo/database";
import {
  extractSessionToken,
  getCachedSession,
  setCachedSession,
} from "@repo/redis";

type AuthSession = Awaited<ReturnType<typeof auth.api.getSession>>;

export async function getRequestSession(
  headers: Headers,
): Promise<AuthSession> {
  const cookie = headers.get("cookie") ?? undefined;
  const token = extractSessionToken(cookie);

  if (token) {
    const cached = await getCachedSession<AuthSession>(token);

    if (cached) {
      return cached;
    }
  }

  const session = await auth.api.getSession({ headers });

  if (token && session) {
    await setCachedSession(token, session);
  }

  return session;
}

export { prisma };
