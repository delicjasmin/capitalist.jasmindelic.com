import { createTRPCRouter } from "./trpc";
import { gameRouter } from "./routers/game";
import { userRouter } from "./routers/user";

export const appRouter = createTRPCRouter({
  user: userRouter,
  game: gameRouter,
});

export type AppRouter = typeof appRouter;
