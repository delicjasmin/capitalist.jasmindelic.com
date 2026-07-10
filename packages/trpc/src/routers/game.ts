import type { PrismaClient } from "@repo/database";
import { createInitialState } from "@repo/engine";
import { MAX_PLAYERS, MIN_PLAYERS } from "@repo/shared";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  assertGameMember,
  findActiveGameForUser,
  gameActionSchema,
  gameWithPlayersInclude,
  GameServiceError,
  generateUniqueGameCode,
  getNextAvailableSeat,
  hydrateGameFromRedis,
  performGameAction,
  serializeLobby,
  serializePublicGame,
  warmRedisGameState,
  type GameWithPlayers,
} from "@repo/game-server";
import { notifyGameRoomUpdate } from "../lib/game-notify";
import { createTRPCRouter, protectedProcedure } from "../trpc";

const gameCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .length(6, "Game code must be 6 characters");

const gameLookupSchema = z
  .object({
    gameId: z.string().cuid().optional(),
    code: gameCodeSchema.optional(),
  })
  .refine(
    (input) => (input.gameId !== undefined) !== (input.code !== undefined),
    "Provide either gameId or code",
  );

async function loadGame(
  prisma: PrismaClient,
  where: { id: string } | { code: string },
): Promise<GameWithPlayers> {
  const game = await prisma.game.findUnique({
    where,
    include: gameWithPlayersInclude,
  });

  if (!game) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Game not found" });
  }

  return hydrateGameFromRedis(game);
}

function toTRPCError(error: GameServiceError): TRPCError {
  return new TRPCError({ code: error.code, message: error.message });
}

function assertWaiting(game: GameWithPlayers) {
  if (game.status !== "WAITING") {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Game is not accepting lobby changes",
    });
  }
}

function assertMember(game: GameWithPlayers, userId: string) {
  try {
    assertGameMember(game, userId);
  } catch (error) {
    if (error instanceof GameServiceError) {
      throw toTRPCError(error);
    }
    throw error;
  }
}

function assertNoOtherActiveGame(
  activeGame: GameWithPlayers | null,
  allowedGameId?: string,
) {
  if (!activeGame) {
    return;
  }

  if (allowedGameId && activeGame.id === allowedGameId) {
    return;
  }

  throw new TRPCError({
    code: "BAD_REQUEST",
    message: `You are already in game ${activeGame.code}. Rejoin that game or wait until it finishes.`,
  });
}

export const gameRouter = createTRPCRouter({
  activeForMe: protectedProcedure.query(async ({ ctx }) => {
    const game = await findActiveGameForUser(ctx.prisma, ctx.user.id);

    if (!game) {
      return null;
    }

    return {
      id: game.id,
      code: game.code,
      status: game.status,
    };
  }),

  create: protectedProcedure.mutation(async ({ ctx }) => {
    const activeGame = await findActiveGameForUser(ctx.prisma, ctx.user.id);
    assertNoOtherActiveGame(activeGame);

    const game = await ctx.prisma.$transaction(async (tx) => {
      const code = await generateUniqueGameCode(tx);

      return tx.game.create({
        data: {
          code,
          hostId: ctx.user.id,
          players: {
            create: {
              userId: ctx.user.id,
              seat: 0,
              isReady: false,
            },
          },
        },
        include: gameWithPlayersInclude,
      });
    });

    return serializeLobby(game, ctx.user.id);
  }),

  join: protectedProcedure
    .input(z.object({ code: gameCodeSchema }))
    .mutation(async ({ ctx, input }) => {
      const game = await loadGame(ctx.prisma, { code: input.code });
      const existingMember = game.players.find(
        (player) => player.userId === ctx.user.id,
      );

      if (existingMember) {
        return serializeLobby(game, ctx.user.id);
      }

      const activeGame = await findActiveGameForUser(ctx.prisma, ctx.user.id);
      assertNoOtherActiveGame(activeGame, game.id);

      assertWaiting(game);

      if (game.players.length >= MAX_PLAYERS) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Game is full",
        });
      }

      const seat = getNextAvailableSeat(game.players);

      if (seat === null) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "No seats available",
        });
      }

      const updatedGame = await ctx.prisma.game.update({
        where: { id: game.id },
        data: {
          players: {
            create: {
              userId: ctx.user.id,
              seat,
              isReady: false,
            },
          },
        },
        include: gameWithPlayersInclude,
      });

      await notifyGameRoomUpdate(
        updatedGame.id,
        serializePublicGame(updatedGame),
      );

      return serializeLobby(updatedGame, ctx.user.id);
    }),

  get: protectedProcedure
    .input(gameLookupSchema)
    .query(async ({ ctx, input }) => {
      const game = input.gameId
        ? await loadGame(ctx.prisma, { id: input.gameId })
        : await loadGame(ctx.prisma, { code: input.code! });

      return serializeLobby(game, ctx.user.id);
    }),

  setReady: protectedProcedure
    .input(
      z.object({
        gameId: z.string().cuid(),
        isReady: z.boolean(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const game = await loadGame(ctx.prisma, { id: input.gameId });
      assertWaiting(game);
      assertMember(game, ctx.user.id);

      const updatedGame = await ctx.prisma.game.update({
        where: { id: input.gameId },
        data: {
          players: {
            update: {
              where: {
                gameId_userId: {
                  gameId: input.gameId,
                  userId: ctx.user.id,
                },
              },
              data: {
                isReady: input.isReady,
              },
            },
          },
        },
        include: gameWithPlayersInclude,
      });

      const broadcast = serializePublicGame(updatedGame);
      await notifyGameRoomUpdate(input.gameId, broadcast);
      return serializeLobby(updatedGame, ctx.user.id);
    }),

  start: protectedProcedure
    .input(z.object({ gameId: z.string().cuid() }))
    .mutation(async ({ ctx, input }) => {
      const game = await loadGame(ctx.prisma, { id: input.gameId });
      assertWaiting(game);

      if (game.hostId !== ctx.user.id) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Only the host can start the game",
        });
      }

      if (game.players.length < MIN_PLAYERS) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `At least ${MIN_PLAYERS} players are required to start`,
        });
      }

      const allReady = game.players.every((player) => player.isReady);

      if (!allReady) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "All players must be ready before starting",
        });
      }

      const playerIds = [...game.players]
        .sort((a, b) => a.seat - b.seat)
        .map((player) => player.userId);

      const state = createInitialState(playerIds);

      const updatedGame = await ctx.prisma.game.update({
        where: { id: game.id },
        data: {
          status: "IN_PROGRESS",
          state:
            state as unknown as import("@repo/database").Prisma.InputJsonValue,
        },
        include: gameWithPlayersInclude,
      });

      await warmRedisGameState(updatedGame.id, state);

      await notifyGameRoomUpdate(
        updatedGame.id,
        serializePublicGame(updatedGame),
      );

      return serializeLobby(updatedGame, ctx.user.id);
    }),

  action: protectedProcedure
    .input(
      z.object({
        gameId: z.string().cuid(),
        action: gameActionSchema,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      try {
        const { lobby, broadcast } = await performGameAction(
          ctx.prisma,
          input.gameId,
          ctx.user.id,
          input.action,
        );
        await notifyGameRoomUpdate(input.gameId, broadcast);
        return lobby;
      } catch (error) {
        if (error instanceof GameServiceError) {
          throw toTRPCError(error);
        }
        throw error;
      }
    }),
});
