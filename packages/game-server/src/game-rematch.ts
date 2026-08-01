import type { Prisma, PrismaClient } from "@repo/database";
import { createInitialState } from "@repo/engine";
import {
  getRedisClient,
  isRedisEnabled,
  withRedisTimeout,
} from "@repo/redis";
import type {
  RematchReadyPayload,
  RematchVotePublic,
  RematchVoteStatus,
} from "@repo/types";
import {
  REMATCH_VOTE_DURATION_MS,
  REMATCH_WINDOW_MS,
} from "@repo/types";
import { gameRematchKey } from "./game-persistence";
import {
  generateUniqueGameCode,
  gameWithPlayersInclude,
  type GameWithPlayers,
} from "./game-lobby";
import { warmRedisGameState, withGameLock } from "./game-redis";
import {
  assertGameMember,
  GameServiceError,
  serializePublicGame,
  type PublicGameUpdate,
} from "./game-service";

export type { RematchReadyPayload, RematchVotePublic, RematchVoteStatus };
export { REMATCH_VOTE_DURATION_MS, REMATCH_WINDOW_MS };

export interface RematchVoteResult {
  status: RematchVoteStatus;
  game: PublicGameUpdate | null;
  rematch: RematchReadyPayload | null;
}

interface RematchVoteStored {
  initiatorId: string;
  startedAtMs: number;
  expiresAtMs: number;
  yesVoterIds: string[];
}

function toPublicVote(
  stored: RematchVoteStored,
  neededYes: number,
): RematchVotePublic {
  return {
    initiatorId: stored.initiatorId,
    startedAtMs: stored.startedAtMs,
    expiresAtMs: stored.expiresAtMs,
    yesVoterIds: [...stored.yesVoterIds],
    neededYes,
  };
}

function finishedAtMs(game: GameWithPlayers): number | null {
  return game.finishedAt ? game.finishedAt.getTime() : null;
}

export function isRematchEligible(game: GameWithPlayers, nowMs = Date.now()) {
  if (game.status !== "FINISHED") {
    return false;
  }
  if (game.rematchConsumedAt) {
    return false;
  }
  const finished = finishedAtMs(game);
  if (finished === null) {
    return false;
  }
  return nowMs - finished <= REMATCH_WINDOW_MS;
}

async function getStoredVote(
  gameId: string,
): Promise<RematchVoteStored | null> {
  const redis = await getRedisClient();
  if (!redis) {
    return null;
  }

  try {
    const raw = await withRedisTimeout(redis.get(gameRematchKey(gameId)), {
      label: `rematch.get:${gameId}`,
    });
    return raw ? (JSON.parse(raw) as RematchVoteStored) : null;
  } catch (error) {
    console.error("Redis rematch get failed", error);
    return null;
  }
}

async function setStoredVote(
  gameId: string,
  vote: RematchVoteStored,
): Promise<void> {
  const redis = await getRedisClient();
  if (!redis) {
    throw new GameServiceError("BAD_REQUEST", "Live sync requires Redis");
  }

  const ttlSeconds = Math.max(
    1,
    Math.ceil((vote.expiresAtMs - Date.now()) / 1000) + 5,
  );

  await withRedisTimeout(
    redis.set(gameRematchKey(gameId), JSON.stringify(vote), {
      EX: ttlSeconds,
    }),
    { label: `rematch.set:${gameId}` },
  );
}

async function clearStoredVote(gameId: string): Promise<void> {
  const redis = await getRedisClient();
  if (!redis) {
    return;
  }

  try {
    await withRedisTimeout(redis.del([gameRematchKey(gameId)]), {
      label: `rematch.clear:${gameId}`,
    });
  } catch (error) {
    console.error("Redis rematch clear failed", error);
  }
}

async function markRematchConsumed(
  prisma: PrismaClient,
  gameId: string,
): Promise<GameWithPlayers> {
  await clearStoredVote(gameId);
  return prisma.game.update({
    where: { id: gameId },
    data: { rematchConsumedAt: new Date() },
    include: gameWithPlayersInclude,
  });
}

async function expireVoteIfNeeded(
  prisma: PrismaClient,
  game: GameWithPlayers,
  stored: RematchVoteStored | null,
): Promise<{ game: GameWithPlayers; stored: RematchVoteStored | null }> {
  if (!stored) {
    return { game, stored: null };
  }

  if (Date.now() <= stored.expiresAtMs) {
    return { game, stored };
  }

  const consumed = await markRematchConsumed(prisma, game.id);
  return { game: consumed, stored: null };
}

async function loadFinishedGame(
  prisma: PrismaClient,
  gameId: string,
  userId: string,
): Promise<GameWithPlayers> {
  const game = await prisma.game.findUnique({
    where: { id: gameId },
    include: gameWithPlayersInclude,
  });

  if (!game) {
    throw new GameServiceError("NOT_FOUND", "Game not found");
  }

  assertGameMember(game, userId);

  if (game.status !== "FINISHED") {
    throw new GameServiceError("BAD_REQUEST", "Game is not finished");
  }

  return game;
}

function idleStatus(game: GameWithPlayers): RematchVoteStatus {
  return {
    vote: null,
    eligible: isRematchEligible(game),
  };
}

export async function getRematchVoteStatusForGame(
  prisma: PrismaClient,
  gameId: string,
  userId: string,
): Promise<RematchVoteStatus> {
  if (!isRedisEnabled()) {
    try {
      const game = await loadFinishedGame(prisma, gameId, userId);
      return idleStatus(game);
    } catch {
      return { vote: null, eligible: false };
    }
  }

  try {
    let game = await loadFinishedGame(prisma, gameId, userId);
    const stored = await getStoredVote(gameId);
    const expired = await expireVoteIfNeeded(prisma, game, stored);
    game = expired.game;

    if (!expired.stored) {
      return idleStatus(game);
    }

    return {
      vote: toPublicVote(expired.stored, game.players.length),
      eligible: true,
    };
  } catch {
    return { vote: null, eligible: false };
  }
}

async function createRematchGame(
  prisma: PrismaClient,
  source: GameWithPlayers,
): Promise<GameWithPlayers> {
  const playerIds = [...source.players]
    .sort((a, b) => a.seat - b.seat)
    .map((player) => player.userId);

  if (playerIds.length < 2) {
    throw new GameServiceError("BAD_REQUEST", "Not enough players to rematch");
  }

  const state = createInitialState(playerIds);

  const created = await prisma.$transaction(async (tx) => {
    const code = await generateUniqueGameCode(tx);

    return tx.game.create({
      data: {
        code,
        hostId: source.hostId,
        status: "IN_PROGRESS",
        state: state as unknown as Prisma.InputJsonValue,
        players: {
          create: source.players.map((player) => ({
            userId: player.userId,
            seat: player.seat,
            isReady: true,
          })),
        },
      },
      include: gameWithPlayersInclude,
    });
  });

  await warmRedisGameState(created.id, state);
  return created;
}

export async function startRematchVote(
  prisma: PrismaClient,
  gameId: string,
  userId: string,
): Promise<RematchVoteResult> {
  if (!isRedisEnabled()) {
    throw new GameServiceError(
      "BAD_REQUEST",
      "Rematch votes require Redis live sync",
    );
  }

  return withGameLock(gameId, async () => {
    let game = await loadFinishedGame(prisma, gameId, userId);
    const stored = await getStoredVote(gameId);
    const expired = await expireVoteIfNeeded(prisma, game, stored);
    game = expired.game;

    if (!isRematchEligible(game)) {
      throw new GameServiceError(
        "BAD_REQUEST",
        "Rematch is no longer available",
      );
    }

    if (game.players.length < 2) {
      throw new GameServiceError("BAD_REQUEST", "Not enough players to rematch");
    }

    if (expired.stored) {
      throw new GameServiceError(
        "BAD_REQUEST",
        "A rematch vote is already open",
      );
    }

    const neededYes = game.players.length;
    const now = Date.now();
    const vote: RematchVoteStored = {
      initiatorId: userId,
      startedAtMs: now,
      expiresAtMs: now + REMATCH_VOTE_DURATION_MS,
      yesVoterIds: [userId],
    };

    // Solo / already unanimous (shouldn't happen with 2+ players, but handle).
    if (vote.yesVoterIds.length >= neededYes) {
      const rematchGame = await createRematchGame(prisma, game);
      const consumed = await markRematchConsumed(prisma, game.id);
      return {
        status: { vote: null, eligible: false },
        game: serializePublicGame(consumed),
        rematch: { id: rematchGame.id, code: rematchGame.code },
      };
    }

    await setStoredVote(gameId, vote);

    return {
      status: {
        vote: toPublicVote(vote, neededYes),
        eligible: true,
      },
      game: null,
      rematch: null,
    };
  });
}

export async function castRematchYes(
  prisma: PrismaClient,
  gameId: string,
  userId: string,
): Promise<RematchVoteResult> {
  if (!isRedisEnabled()) {
    throw new GameServiceError(
      "BAD_REQUEST",
      "Rematch votes require Redis live sync",
    );
  }

  return withGameLock(gameId, async () => {
    let game = await loadFinishedGame(prisma, gameId, userId);
    const stored = await getStoredVote(gameId);
    const expired = await expireVoteIfNeeded(prisma, game, stored);
    game = expired.game;

    if (!expired.stored) {
      return {
        status: idleStatus(game),
        game: game.rematchConsumedAt ? serializePublicGame(game) : null,
        rematch: null,
      };
    }

    if (expired.stored.yesVoterIds.includes(userId)) {
      return {
        status: {
          vote: toPublicVote(expired.stored, game.players.length),
          eligible: true,
        },
        game: null,
        rematch: null,
      };
    }

    const nextVote: RematchVoteStored = {
      ...expired.stored,
      yesVoterIds: [...expired.stored.yesVoterIds, userId],
    };

    const neededYes = game.players.length;
    if (nextVote.yesVoterIds.length >= neededYes) {
      const rematchGame = await createRematchGame(prisma, game);
      const consumed = await markRematchConsumed(prisma, game.id);
      return {
        status: { vote: null, eligible: false },
        game: serializePublicGame(consumed),
        rematch: { id: rematchGame.id, code: rematchGame.code },
      };
    }

    await setStoredVote(gameId, nextVote);

    return {
      status: {
        vote: toPublicVote(nextVote, neededYes),
        eligible: true,
      },
      game: null,
      rematch: null,
    };
  });
}

/** Client-side local expiry: mark ineligible after timeout without waiting for server. */
export async function acknowledgeRematchExpiry(
  prisma: PrismaClient,
  gameId: string,
  userId: string,
): Promise<RematchVoteResult> {
  if (!isRedisEnabled()) {
    return {
      status: { vote: null, eligible: false },
      game: null,
      rematch: null,
    };
  }

  return withGameLock(gameId, async () => {
    let game = await loadFinishedGame(prisma, gameId, userId);
    const stored = await getStoredVote(gameId);
    const expired = await expireVoteIfNeeded(prisma, game, stored);
    game = expired.game;

    return {
      status: idleStatus(game),
      game: game.rematchConsumedAt ? serializePublicGame(game) : null,
      rematch: null,
    };
  });
}
