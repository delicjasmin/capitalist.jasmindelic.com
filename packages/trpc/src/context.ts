import { getRequestSession, prisma } from "./lib/session";

export async function createTRPCContext(opts: { headers: Headers }) {
  const session = await getRequestSession(opts.headers);

  return { session, prisma };
}

export type Context = Awaited<ReturnType<typeof createTRPCContext>>;
