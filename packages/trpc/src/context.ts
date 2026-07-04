import { auth } from "@repo/auth";
import { prisma } from "@repo/database";

export async function createTRPCContext(opts: { headers: Headers }) {
  const session = await auth.api.getSession({ headers: opts.headers });

  return { session, prisma };
}

export type Context = Awaited<ReturnType<typeof createTRPCContext>>;
