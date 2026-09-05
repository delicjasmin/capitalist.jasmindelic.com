import type { PrismaClient } from "@repo/database";
import { createInitialState } from "@repo/engine";
import { MAX_PLAYERS, MIN_PLAYERS } from "@repo/shared";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  assertGameMember,
  findActiveGameByCode,
  findActiveGameForUser,
  gameActionSchema,
  gameWithPlayersInclude,
  GameServiceError,
  generateUniqueGameCode,
  getNextAvailableSeat,
  hydrateGameFromRedis,
  leaveWaitingLobby,
  performGameAction,
  rematchFromFinished,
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

async function loadGameById(
  prisma: PrismaClient,
  gameId: string,
): Promise<GameWithPlayers> {
  const game = await prisma.game.findUnique({
    where: { id: gameId },
    include: gameWithPlayersInclude,
  });

  if (!game) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Game not found" });
  }

  return hydrateGameFromRedis(game);
}

/** Resolve live lobby/match by code; fall back to caller's latest finished match for post-game/rematch. */
async function loadGameByCode(
  prisma: PrismaClient,
  code: string,
  userId: string,
): Promise<GameWithPlayers> {
  const active = await findActiveGameByCode(prisma, code);
  if (active) {
    return hydrateGameFromRedis(active);
  }

  const finished = await prisma.game.findFirst({
    where: {
      code,
      status: "FINISHED",
      players: { some: { userId } },
    },
    orderBy: [{ finishedAt: "desc" }, { updatedAt: "desc" }],
    include: gameWithPlayersInclude,
  });

  if (finished) {
    return finished;
  }

  throw new TRPCError({ code: "NOT_FOUND", message: "Game not found" });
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
    message: `You are already in game ${activeGame.code}. Rejoin that game or leave it first.`,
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
              isReady: true,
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
      const existing = await findActiveGameByCode(ctx.prisma, input.code);

      if (existing) {
        const game = await hydrateGameFromRedis(existing);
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
      }

      // Code is free — open a new waiting lobby with this code.
      const activeGame = await findActiveGameForUser(ctx.prisma, ctx.user.id);
      assertNoOtherActiveGame(activeGame);

      try {
        const created = await ctx.prisma.game.create({
          data: {
            code: input.code,
            hostId: ctx.user.id,
            players: {
              create: {
                userId: ctx.user.id,
                seat: 0,
                isReady: true,
              },
            },
          },
          include: gameWithPlayersInclude,
        });

        return serializeLobby(created, ctx.user.id);
      } catch {
        // Race: another player claimed the code first.
        const raced = await findActiveGameByCode(ctx.prisma, input.code);
        if (!raced) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Could not join or create lobby for this code",
          });
        }

        return serializeLobby(await hydrateGameFromRedis(raced), ctx.user.id);
      }
    }),

  leave: protectedProcedure
    .input(z.object({ gameId: z.string().cuid() }))
    .mutation(async ({ ctx, input }) => {
      try {
        const result = await leaveWaitingLobby(
          ctx.prisma,
          input.gameId,
          ctx.user.id,
        );

        if (result.broadcast) {
          await notifyGameRoomUpdate(result.gameId, result.broadcast);
        }

        return {
          deleted: result.deleted,
          lobby: result.lobby,
        };
      } catch (error) {
        if (error instanceof GameServiceError) {
          throw toTRPCError(error);
        }
        throw error;
      }
    }),

  /** Open or join a same-code lobby after a finished match (no vote). */
  rematch: protectedProcedure
    .input(z.object({ gameId: z.string().cuid() }))
    .mutation(async ({ ctx, input }) => {
      try {
        const lobbyGame = await rematchFromFinished(
          ctx.prisma,
          input.gameId,
          ctx.user.id,
        );

        await notifyGameRoomUpdate(
          lobbyGame.id,
          serializePublicGame(lobbyGame),
        );

        return serializeLobby(lobbyGame, ctx.user.id);
      } catch (error) {
        if (error instanceof GameServiceError) {
          throw toTRPCError(error);
        }
        throw error;
      }
    }),

  get: protectedProcedure
    .input(gameLookupSchema)
    .query(async ({ ctx, input }) => {
      const game = input.gameId
        ? await loadGameById(ctx.prisma, input.gameId)
        : await loadGameByCode(ctx.prisma, input.code!, ctx.user.id);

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
      const game = await loadGameById(ctx.prisma, input.gameId);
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
      const game = await loadGameById(ctx.prisma, input.gameId);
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
