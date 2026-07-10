import {
  extractSessionToken,
  getCachedSession,
  invalidateCachedSession,
  setCachedSession,
} from "@repo/redis";
import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "./auth";

const { GET: authGET, POST: authPOST } = toNextJsHandler(auth);

type AuthSession = Awaited<ReturnType<typeof auth.api.getSession>>;

export async function GET(request: Request) {
  const url = new URL(request.url);

  if (url.pathname.endsWith("/get-session")) {
    const cookie = request.headers.get("cookie") ?? undefined;
    const token = extractSessionToken(cookie);

    if (token) {
      const cached = await getCachedSession<AuthSession>(token);

      if (cached) {
        return Response.json(cached);
      }
    }

    const response = await authGET(request);

    if (response.ok && token) {
      const session = (await response.clone().json()) as AuthSession;
      await setCachedSession(token, session);
    }

    return response;
  }

  return authGET(request);
}

export async function POST(request: Request) {
  const url = new URL(request.url);
  const response = await authPOST(request);

  if (url.pathname.endsWith("/sign-out")) {
    const token = extractSessionToken(
      request.headers.get("cookie") ?? undefined,
    );

    if (token) {
      await invalidateCachedSession(token);
    }
  }

  return response;
}
