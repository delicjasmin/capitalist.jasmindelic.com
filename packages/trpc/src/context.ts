import { getCachedAuthSession } from "@repo/auth";
import { prisma } from "@repo/database";

export async function createTRPCContext(opts: { headers: Headers }) {
  const session = await getCachedAuthSession(opts.headers);

  return { session, prisma };
}

export type Context = Awaited<ReturnType<typeof createTRPCContext>>;
