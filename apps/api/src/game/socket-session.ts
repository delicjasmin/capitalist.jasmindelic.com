import { auth } from "@repo/auth";
import {
  extractSessionToken,
  getCachedSession,
  setCachedSession,
} from "@repo/redis";

type AuthSession = Awaited<ReturnType<typeof auth.api.getSession>>;

export async function getSocketSession(
  cookieHeader: string | undefined,
): Promise<AuthSession> {
  const token = extractSessionToken(cookieHeader);

  if (token) {
    const cached = await getCachedSession<AuthSession>(token);

    if (cached) {
      return cached;
    }
  }

  const headers = new Headers(
    cookieHeader ? { cookie: cookieHeader } : undefined,
  );
  const session = await auth.api.getSession({ headers });

  if (token && session) {
    await setCachedSession(token, session);
  }

  return session;
}
