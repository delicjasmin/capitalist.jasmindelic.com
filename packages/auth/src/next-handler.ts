import {
  extractSessionToken,
  invalidateCachedSession,
} from "@repo/redis";
import { toNextJsHandler } from "better-auth/next-js";
import { auth, getCachedAuthSession } from "./auth";

const { GET: authGET, POST: authPOST } = toNextJsHandler(auth);

export async function GET(request: Request) {
  const url = new URL(request.url);

  if (url.pathname.endsWith("/get-session")) {
    const session = await getCachedAuthSession(request.headers);
    return Response.json(session);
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
