import type { Prisma, PrismaClient } from "@repo/database";
import { applyAction, createInitialState } from "@repo/engine";
import { MAX_PLAYERS, MIN_PLAYERS } from "@repo/shared";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { gameActionSchema, parseGameState } from "../lib/game-action";
import {
  gameWithPlayersInclude,
  generateUniqueGameCode,
  getNextAvailableSeat,
  serializeLobby,
  type GameWithPlayers,
} from "../lib/game-lobby";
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
    (input) =>
      (input.gameId !== undefined) !== (input.code !== undefined),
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

  return game;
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
  const isMember = game.players.some((player) => player.userId === userId);

  if (!isMember) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "You are not a member of this game",
    });
  }
}

function assertInProgress(game: GameWithPlayers) {
  if (game.status !== "IN_PROGRESS") {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Game is not in progress",
    });
  }

  if (!game.state) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Game state is missing",
    });
  }
}

export const gameRouter = createTRPCRouter({
  create: protectedProcedure.mutation(async ({ ctx }) => {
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

      return serializeLobby(updatedGame, ctx.user.id);
    }),

  get: protectedProcedure.input(gameLookupSchema).query(async ({ ctx, input }) => {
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

      await ctx.prisma.gamePlayer.update({
        where: {
          gameId_userId: {
            gameId: input.gameId,
            userId: ctx.user.id,
          },
        },
        data: {
          isReady: input.isReady,
        },
      });

      const updatedGame = await loadGame(ctx.prisma, { id: input.gameId });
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
          state: state as unknown as Prisma.InputJsonValue,
        },
        include: gameWithPlayersInclude,
      });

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
      const game = await loadGame(ctx.prisma, { id: input.gameId });
      assertInProgress(game);
      assertMember(game, ctx.user.id);

      const currentState = parseGameState(game.state);
      const result = applyAction(currentState, input.action, ctx.user.id);

      if (!result.ok) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: result.reason,
        });
      }

      const updatedGame = await ctx.prisma.game.update({
        where: { id: game.id },
        data: {
          state: result.state as unknown as Prisma.InputJsonValue,
        },
        include: gameWithPlayersInclude,
      });

      return serializeLobby(updatedGame, ctx.user.id);
    }),
});
