import type { Prisma, PrismaClient } from "@repo/database";
import {
  applyAction,
  isGameFinished,
  normalizeGameState,
  resolveStaleGoRace,
  resolveUnpayableDebtState,
} from "@repo/engine";
import { isRedisEnabled } from "@repo/redis";
import type { GameAction, GameState } from "@repo/types";
import { parseGameState } from "./game-action";
import {
  shouldPgCheckpoint,
  shouldPgCheckpointOnReconcile,
} from "./game-persistence";
import {
  gameWithPlayersInclude,
  serializeLobby,
  type GameWithPlayers,
  type LobbySnapshot,
} from "./game-lobby";
import {
  clearRedisGame,
  getLastPgSaveMs,
  getRedisGameState,
  setLastPgSaveMs,
  setRedisGameState,
  warmRedisGameState,
  withGameLock,
} from "./game-redis";

export type GameServiceErrorCode = "NOT_FOUND" | "BAD_REQUEST" | "FORBIDDEN";

export class GameServiceError extends Error {
  constructor(
    public readonly code: GameServiceErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "GameServiceError";
  }
}

export interface PublicGameUpdate {
  id: string;
  code: string;
  status: LobbySnapshot["status"];
  hostId: string;
  players: LobbySnapshot["players"];
  state: LobbySnapshot["state"];
  finishedAt: string | null;
  rematchConsumedAt: string | null;
}

function reconcileState(state: GameState): GameState {
  return resolveUnpayableDebtState(
    resolveStaleGoRace(normalizeGameState(state)),
  );
}

function mergeGameState(
  game: GameWithPlayers,
  state: GameState,
  status?: GameWithPlayers["status"],
): GameWithPlayers {
  return {
    ...game,
    status: status ?? game.status,
    state: state as unknown as Prisma.JsonValue,
  };
}

export async function loadGameById(
  prisma: PrismaClient,
  gameId: string,
): Promise<GameWithPlayers> {
  const game = await prisma.game.findUnique({
    where: { id: gameId },
    include: gameWithPlayersInclude,
  });

  if (!game) {
    throw new GameServiceError("NOT_FOUND", "Game not found");
  }

  return hydrateGameFromRedis(game);
}

export async function hydrateGameFromRedis(
  game: GameWithPlayers,
): Promise<GameWithPlayers> {
  if (game.status !== "IN_PROGRESS" || !isRedisEnabled()) {
    return game;
  }

  const redisState = await getRedisGameState(game.id);

  if (!redisState) {
    return game;
  }

  return mergeGameState(game, redisState);
}

export function assertGameMember(game: GameWithPlayers, userId: string) {
  const isMember = game.players.some((player) => player.userId === userId);

  if (!isMember) {
    throw new GameServiceError(
      "FORBIDDEN",
      "You are not a member of this game",
    );
  }
}

export function assertGameInProgress(game: GameWithPlayers) {
  if (game.status !== "IN_PROGRESS") {
    throw new GameServiceError("BAD_REQUEST", "Game is not in progress");
  }

  if (!game.state) {
    throw new GameServiceError("BAD_REQUEST", "Game state is missing");
  }
}

export function serializePublicGame(game: GameWithPlayers): PublicGameUpdate {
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
    state: (game.state as LobbySnapshot["state"]) ?? null,
    finishedAt: game.finishedAt?.toISOString() ?? null,
    rematchConsumedAt: game.rematchConsumedAt?.toISOString() ?? null,
  };
}

export async function persistGameCheckpoint(
  prisma: PrismaClient,
  game: GameWithPlayers,
  state: GameState,
): Promise<GameWithPlayers> {
  const gameFinished = isGameFinished(state);
  const nowMs = Date.now();
  const finishingNow = gameFinished && !game.finishedAt;

  const updatedGame = await prisma.game.update({
    where: { id: game.id },
    data: {
      state: state as unknown as Prisma.InputJsonValue,
      ...(gameFinished
        ? {
            status: "FINISHED" as const,
            ...(finishingNow ? { finishedAt: new Date(nowMs) } : {}),
          }
        : {}),
    },
    include: gameWithPlayersInclude,
  });

  await setRedisGameState(game.id, state);
  await setLastPgSaveMs(game.id, nowMs);

  if (gameFinished) {
    await clearRedisGame(game.id);
  }

  return updatedGame;
}

async function persistGameAction(
  prisma: PrismaClient,
  game: GameWithPlayers,
  action: GameAction,
  state: GameState,
): Promise<GameWithPlayers> {
  const lastPgSaveMs = await getLastPgSaveMs(game.id);
  const checkpoint = shouldPgCheckpoint(action, state, lastPgSaveMs);

  await setRedisGameState(game.id, state);

  if (!checkpoint) {
    return mergeGameState(
      game,
      state,
      isGameFinished(state) ? "FINISHED" : game.status,
    );
  }

  return persistGameCheckpoint(prisma, game, state);
}

/** Run stale GO race + debt reconciliation in memory; persist when state changes. */
export async function reconcileGameIfNeeded(
  prisma: PrismaClient,
  game: GameWithPlayers,
): Promise<GameWithPlayers> {
  if (game.status !== "IN_PROGRESS" || !game.state) {
    return game;
  }

  const hydrated = await hydrateGameFromRedis(game);
  const sourceState =
    (hydrated.state as GameState | null) ??
    (game.state as unknown as GameState);
  const normalized = normalizeGameState(sourceState);
  const reconciled = reconcileState(normalized);

  if (!shouldPgCheckpointOnReconcile(normalized, reconciled)) {
    return hydrated;
  }

  if (isRedisEnabled()) {
    await setRedisGameState(game.id, reconciled);
    return persistGameCheckpoint(prisma, game, reconciled);
  }

  const gameFinished = isGameFinished(reconciled);

  return prisma.game.update({
    where: { id: game.id },
    data: {
      state: reconciled as unknown as Prisma.InputJsonValue,
      ...(gameFinished
        ? {
            status: "FINISHED" as const,
            ...(game.finishedAt ? {} : { finishedAt: new Date() }),
          }
        : {}),
    },
    include: gameWithPlayersInclude,
  });
}

async function performGameActionWithPostgres(
  prisma: PrismaClient,
  gameId: string,
  userId: string,
  action: GameAction,
): Promise<{ lobby: LobbySnapshot; broadcast: PublicGameUpdate }> {
  let game = await prisma.game.findUnique({
    where: { id: gameId },
    include: gameWithPlayersInclude,
  });

  if (!game) {
    throw new GameServiceError("NOT_FOUND", "Game not found");
  }

  assertGameMember(game, userId);
  game = await reconcileGameIfNeeded(prisma, game);

  const currentState = parseGameState(game.state);

  if (isGameFinished(currentState)) {
    return {
      lobby: serializeLobby(game, userId),
      broadcast: serializePublicGame(game),
    };
  }

  assertGameInProgress(game);

  const result = applyAction(currentState, action, userId);

  if (!result.ok) {
    throw new GameServiceError("BAD_REQUEST", result.reason);
  }

  const updatedGame = await persistGameCheckpoint(prisma, game, result.state);

  return {
    lobby: serializeLobby(updatedGame, userId),
    broadcast: serializePublicGame(updatedGame),
  };
}

async function performGameActionWithRedis(
  prisma: PrismaClient,
  gameId: string,
  userId: string,
  action: GameAction,
): Promise<{ lobby: LobbySnapshot; broadcast: PublicGameUpdate }> {
  return withGameLock(gameId, async () => {
    let game = await prisma.game.findUnique({
      where: { id: gameId },
      include: gameWithPlayersInclude,
    });

    if (!game) {
      throw new GameServiceError("NOT_FOUND", "Game not found");
    }

    assertGameMember(game, userId);

    const redisState = await getRedisGameState(gameId);
    if (redisState) {
      game = mergeGameState(game, redisState);
    } else if (game.state) {
      await warmRedisGameState(gameId, game.state as unknown as GameState);
    }

    game = await reconcileGameIfNeeded(prisma, game);

    const currentState = parseGameState(game.state);

    if (isGameFinished(currentState)) {
      return {
        lobby: serializeLobby(game, userId),
        broadcast: serializePublicGame(game),
      };
    }

    assertGameInProgress(game);

    const result = applyAction(currentState, action, userId);

    if (!result.ok) {
      throw new GameServiceError("BAD_REQUEST", result.reason);
    }

    const updatedGame = await persistGameAction(
      prisma,
      game,
      action,
      result.state,
    );

    return {
      lobby: serializeLobby(updatedGame, userId),
      broadcast: serializePublicGame(updatedGame),
    };
  });
}

export async function performGameAction(
  prisma: PrismaClient,
  gameId: string,
  userId: string,
  action: GameAction,
): Promise<{ lobby: LobbySnapshot; broadcast: PublicGameUpdate }> {
  if (isRedisEnabled()) {
    const game = await prisma.game.findUnique({
      where: { id: gameId },
      select: { status: true },
    });

    if (!game) {
      throw new GameServiceError("NOT_FOUND", "Game not found");
    }

    if (game.status === "IN_PROGRESS") {
      return performGameActionWithRedis(prisma, gameId, userId, action);
    }
  }

  return performGameActionWithPostgres(prisma, gameId, userId, action);
}

export { warmRedisGameState };
