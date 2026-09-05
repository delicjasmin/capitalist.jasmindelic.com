import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { prisma } from "@repo/database";
import {
  extractSessionToken,
  getCachedSession,
  setCachedSession,
} from "@repo/redis";

export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  emailAndPassword: {
    enabled: true,
  },
  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID as string,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
    },
  },
  trustedOrigins: [process.env.BETTER_AUTH_URL ?? "http://localhost:3000"],
});

export type Session = typeof auth.$Infer.Session;
export type AuthSession = Awaited<ReturnType<typeof auth.api.getSession>>;

/** Cookie token → Redis session cache → better-auth getSession. */
export async function getCachedAuthSession(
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
