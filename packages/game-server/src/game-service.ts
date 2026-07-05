import type { Prisma, PrismaClient } from "@repo/database";
import {
  applyAction,
  isGameFinished,
  normalizeGameState,
  resolveStaleGoRace,
  resolveUnpayableDebtState,
} from "@repo/engine";
import type { GameAction, GameState } from "@repo/types";
import { parseGameState } from "./game-action";
import {
  gameWithPlayersInclude,
  serializeLobby,
  type GameWithPlayers,
  type LobbySnapshot,
} from "./game-lobby";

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

  return game;
}

export function assertGameMember(game: GameWithPlayers, userId: string) {
  const isMember = game.players.some((player) => player.userId === userId);

  if (!isMember) {
    throw new GameServiceError("FORBIDDEN", "You are not a member of this game");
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
  };
}

function goRaceProgressed(before: GameState, after: GameState): boolean {
  return (
    before.phase !== after.phase ||
    before.eventSeq !== after.eventSeq ||
    before.goRace?.stage !== after.goRace?.stage ||
    before.goRace?.raceStartedAtMs !== after.goRace?.raceStartedAtMs ||
    (before.goRace !== null) !== (after.goRace !== null)
  );
}

export async function reconcileStaleGoRace(
  prisma: PrismaClient,
  game: GameWithPlayers,
): Promise<GameWithPlayers> {
  if (game.status !== "IN_PROGRESS" || !game.state) {
    return game;
  }

  const normalized = normalizeGameState(game.state as unknown as GameState);
  const reconciled = resolveStaleGoRace(normalized);

  if (!goRaceProgressed(normalized, reconciled)) {
    return game;
  }

  return prisma.game.update({
    where: { id: game.id },
    data: {
      state: reconciled as unknown as Prisma.InputJsonValue,
    },
    include: gameWithPlayersInclude,
  });
}

function unpayableDebtResolved(before: GameState, after: GameState): boolean {
  return (
    before.phase !== after.phase ||
    before.winnerId !== after.winnerId ||
    before.pendingDebtQueue.length !== after.pendingDebtQueue.length ||
    before.players.some(
      (player, index) => player.bankrupt !== after.players[index]?.bankrupt,
    )
  );
}

export async function reconcileUnpayableDebt(
  prisma: PrismaClient,
  game: GameWithPlayers,
): Promise<GameWithPlayers> {
  if (game.status !== "IN_PROGRESS" || !game.state) {
    return game;
  }

  const normalized = normalizeGameState(game.state as unknown as GameState);
  const reconciled = resolveUnpayableDebtState(normalized);

  if (!unpayableDebtResolved(normalized, reconciled)) {
    return game;
  }

  const gameFinished = isGameFinished(reconciled);

  return prisma.game.update({
    where: { id: game.id },
    data: {
      state: reconciled as unknown as Prisma.InputJsonValue,
      ...(gameFinished ? { status: "FINISHED" as const } : {}),
    },
    include: gameWithPlayersInclude,
  });
}

export async function performGameAction(
  prisma: PrismaClient,
  gameId: string,
  userId: string,
  action: GameAction,
): Promise<{ lobby: LobbySnapshot; broadcast: PublicGameUpdate }> {
  let game = await loadGameById(prisma, gameId);
  assertGameMember(game, userId);

  game = await reconcileStaleGoRace(prisma, game);
  game = await reconcileUnpayableDebt(prisma, game);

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

  const gameFinished = isGameFinished(result.state);

  const updatedGame = await prisma.game.update({
    where: { id: game.id },
    data: {
      state: result.state as unknown as Prisma.InputJsonValue,
      ...(gameFinished ? { status: "FINISHED" as const } : {}),
    },
    include: gameWithPlayersInclude,
  });

  return {
    lobby: serializeLobby(updatedGame, userId),
    broadcast: serializePublicGame(updatedGame),
  };
}
