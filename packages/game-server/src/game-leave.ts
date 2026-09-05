import type { PrismaClient } from "@repo/database";
import {
  gameWithPlayersInclude,
  pickNextHostUserId,
  serializeLobby,
  type GameWithPlayers,
  type LobbySnapshot,
} from "./game-lobby";
import {
  GameServiceError,
  serializePublicGame,
  type PublicGameUpdate,
} from "./game-service";

export interface LeaveLobbyResult {
  /** Null when the lobby was deleted (last player left). */
  lobby: LobbySnapshot | null;
  broadcast: PublicGameUpdate | null;
  /** Game id that was left (for room notify before delete). */
  gameId: string;
  deleted: boolean;
}

/**
 * Leave a WAITING lobby. Host transfer when others remain; delete empty lobby
 * so the join code is released.
 */
export async function leaveWaitingLobby(
  prisma: PrismaClient,
  gameId: string,
  userId: string,
): Promise<LeaveLobbyResult> {
  const game = await prisma.game.findUnique({
    where: { id: gameId },
    include: gameWithPlayersInclude,
  });

  if (!game) {
    throw new GameServiceError("NOT_FOUND", "Game not found");
  }

  if (game.status !== "WAITING") {
    throw new GameServiceError(
      "BAD_REQUEST",
      "You can only leave while the lobby is waiting",
    );
  }

  const membership = game.players.find((player) => player.userId === userId);
  if (!membership) {
    throw new GameServiceError("FORBIDDEN", "You are not a member of this game");
  }

  if (game.players.length <= 1) {
    await prisma.game.delete({ where: { id: gameId } });
    return {
      lobby: null,
      broadcast: null,
      gameId,
      deleted: true,
    };
  }

  const nextHostId =
    game.hostId === userId
      ? pickNextHostUserId(game.players, userId)
      : game.hostId;

  if (!nextHostId) {
    throw new GameServiceError("BAD_REQUEST", "Could not transfer host");
  }

  const updated = await prisma.$transaction(async (tx) => {
    await tx.gamePlayer.delete({
      where: {
        gameId_userId: {
          gameId,
          userId,
        },
      },
    });

    return tx.game.update({
      where: { id: gameId },
      data: {
        hostId: nextHostId,
      },
      include: gameWithPlayersInclude,
    });
  });

  return {
    lobby: serializeLobby(updated, userId),
    broadcast: serializePublicGame(updated),
    gameId,
    deleted: false,
  };
}

export type { GameWithPlayers };
