import type { PrismaClient } from "@repo/database";
import { MAX_PLAYERS } from "@repo/shared";
import {
  findActiveGameByCode,
  findActiveGameForUser,
  gameWithPlayersInclude,
  getNextAvailableSeat,
  type GameWithPlayers,
} from "./game-lobby";
import {
  assertGameMember,
  GameServiceError,
  hydrateGameFromRedis,
} from "./game-service";

/**
 * After a finished match: open or join a WAITING lobby under the same code.
 * If an IN_PROGRESS game already owns the code and the user is a member, rejoin it.
 */
export async function rematchFromFinished(
  prisma: PrismaClient,
  finishedGameId: string,
  userId: string,
): Promise<GameWithPlayers> {
  const source = await prisma.game.findUnique({
    where: { id: finishedGameId },
    include: gameWithPlayersInclude,
  });

  if (!source) {
    throw new GameServiceError("NOT_FOUND", "Game not found");
  }

  assertGameMember(source, userId);

  if (source.status !== "FINISHED") {
    throw new GameServiceError("BAD_REQUEST", "Game is not finished");
  }

  const otherActive = await findActiveGameForUser(prisma, userId);
  if (otherActive && otherActive.code !== source.code) {
    throw new GameServiceError(
      "BAD_REQUEST",
      `You are already in game ${otherActive.code}. Leave it before rematching.`,
    );
  }

  return joinOrCreateRematchLobby(prisma, source.code, userId);
}

async function joinWaitingLobby(
  prisma: PrismaClient,
  lobby: GameWithPlayers,
  userId: string,
): Promise<GameWithPlayers> {
  if (lobby.players.some((player) => player.userId === userId)) {
    return lobby;
  }

  if (lobby.players.length >= MAX_PLAYERS) {
    throw new GameServiceError("BAD_REQUEST", "Lobby is full");
  }

  const seat = getNextAvailableSeat(lobby.players);
  if (seat === null) {
    throw new GameServiceError("BAD_REQUEST", "No seats available");
  }

  return prisma.game.update({
    where: { id: lobby.id },
    data: {
      players: {
        create: {
          userId,
          seat,
          isReady: false,
        },
      },
    },
    include: gameWithPlayersInclude,
  });
}

async function createRematchLobby(
  prisma: PrismaClient,
  code: string,
  userId: string,
): Promise<GameWithPlayers> {
  return prisma.game.create({
    data: {
      code,
      hostId: userId,
      status: "WAITING",
      players: {
        create: {
          userId,
          seat: 0,
          isReady: true,
        },
      },
    },
    include: gameWithPlayersInclude,
  });
}

export async function joinOrCreateRematchLobby(
  prisma: PrismaClient,
  code: string,
  userId: string,
): Promise<GameWithPlayers> {
  const active = await findActiveGameByCode(prisma, code);

  if (active) {
    if (active.status === "IN_PROGRESS") {
      assertGameMember(active, userId);
      return hydrateGameFromRedis(active);
    }

    return joinWaitingLobby(prisma, active, userId);
  }

  try {
    return await createRematchLobby(prisma, code, userId);
  } catch {
    // Race: another player created the lobby first.
    const raced = await findActiveGameByCode(prisma, code);
    if (!raced) {
      throw new GameServiceError("BAD_REQUEST", "Could not open rematch lobby");
    }

    if (raced.status === "IN_PROGRESS") {
      assertGameMember(raced, userId);
      return hydrateGameFromRedis(raced);
    }

    return joinWaitingLobby(prisma, raced, userId);
  }
}
