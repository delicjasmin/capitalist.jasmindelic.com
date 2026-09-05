import type { Prisma, PrismaClient } from "@repo/database";
import type { GameState } from "@repo/types";
import { GAME_CODE_LENGTH, MAX_PLAYERS, generateGameCode } from "@repo/shared";

export const gameWithPlayersInclude = {
  host: {
    select: {
      id: true,
      name: true,
      image: true,
    },
  },
  players: {
    orderBy: {
      seat: "asc" as const,
    },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          image: true,
        },
      },
    },
  },
} satisfies NonNullable<
  Parameters<PrismaClient["game"]["findUnique"]>[0]
>["include"];

export type GameWithPlayers = Prisma.GameGetPayload<{
  include: typeof gameWithPlayersInclude;
}>;

export interface LobbySnapshot {
  id: string;
  code: string;
  status: "WAITING" | "IN_PROGRESS" | "FINISHED";
  hostId: string;
  players: Array<{
    id: string;
    userId: string;
    seat: number;
    isReady: boolean;
    user: {
      id: string;
      name: string;
      image: string | null;
    };
  }>;
  state: GameState | null;
  isHost: boolean;
  isMember: boolean;
  finishedAt: string | null;
}

export function serializeLobby(
  game: GameWithPlayers,
  callerId: string,
): LobbySnapshot {
  const isMember = game.players.some((player) => player.userId === callerId);

  return {
    id: game.id,
    code: game.code,
    status: game.status,
    hostId: game.hostId,
    players: game.players.map((player) => ({
      id: player.id,
      userId: player.userId,
      seat: player.seat,
      isReady: player.isReady,
      user: player.user,
    })),
    state: (game.state as GameState | null) ?? null,
    isHost: game.hostId === callerId,
    isMember,
    finishedAt: game.finishedAt?.toISOString() ?? null,
  };
}

type TransactionClient = Parameters<
  Parameters<PrismaClient["$transaction"]>[0]
>[0];

export async function generateUniqueGameCode(
  tx: Pick<TransactionClient, "game">,
  maxAttempts = 5,
): Promise<string> {
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const code = generateGameCode(GAME_CODE_LENGTH);
    const existing = await tx.game.findFirst({
      where: {
        code,
        status: { in: ["WAITING", "IN_PROGRESS"] },
      },
      select: { id: true },
    });

    if (!existing) {
      return code;
    }
  }

  throw new Error("Failed to generate a unique game code");
}

export async function findActiveGameByCode(
  prisma: PrismaClient,
  code: string,
): Promise<GameWithPlayers | null> {
  return prisma.game.findFirst({
    where: {
      code,
      status: { in: ["WAITING", "IN_PROGRESS"] },
    },
    include: gameWithPlayersInclude,
  });
}

export async function findActiveGameForUser(
  prisma: PrismaClient,
  userId: string,
): Promise<GameWithPlayers | null> {
  const membership = await prisma.gamePlayer.findFirst({
    where: {
      userId,
      game: {
        status: {
          not: "FINISHED",
        },
      },
    },
    orderBy: {
      game: {
        updatedAt: "desc",
      },
    },
    include: {
      game: {
        include: gameWithPlayersInclude,
      },
    },
  });

  return membership?.game ?? null;
}

export function getNextAvailableSeat(
  players: Array<{ seat: number }>,
): number | null {
  const takenSeats = new Set(players.map((player) => player.seat));

  for (let seat = 0; seat < MAX_PLAYERS; seat += 1) {
    if (!takenSeats.has(seat)) {
      return seat;
    }
  }

  return null;
}

export function pickNextHostUserId(
  players: Array<{ userId: string; seat: number }>,
  excludingUserId: string,
): string | null {
  const remaining = players
    .filter((player) => player.userId !== excludingUserId)
    .sort((a, b) => a.seat - b.seat);

  return remaining[0]?.userId ?? null;
}
