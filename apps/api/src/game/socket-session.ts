import { getCachedAuthSession } from "@repo/auth";

export async function getSocketSession(
  cookieHeader: string | undefined,
): Promise<Awaited<ReturnType<typeof getCachedAuthSession>>> {
  return getCachedAuthSession(
    new Headers(cookieHeader ? { cookie: cookieHeader } : undefined),
  );
}
