import type { PrismaClient } from "@repo/database";
import {
  forceFinishGame,
  getActivePlayers,
  isGameFinished,
  normalizeGameState,
} from "@repo/engine";
import {
  getRedisClient,
  isRedisEnabled,
  withRedisTimeout,
} from "@repo/redis";
import type { GameState, GiveUpVotePublic, GiveUpVoteStatus } from "@repo/types";
import {
  GIVE_UP_COOLDOWN_SECONDS,
  GIVE_UP_VOTE_DURATION_MS,
} from "@repo/types";
import { parseGameState } from "./game-action";
import {
  gameGiveUpCooldownKey,
  gameGiveUpKey,
} from "./game-persistence";
import {
  gameWithPlayersInclude,
  type GameWithPlayers,
} from "./game-lobby";
import {
  getRedisGameState,
  warmRedisGameState,
  withGameLock,
} from "./game-redis";
import {
  assertGameInProgress,
  assertGameMember,
  GameServiceError,
  persistGameCheckpoint,
  serializePublicGame,
  type PublicGameUpdate,
} from "./game-service";

export type { GiveUpVotePublic, GiveUpVoteStatus };
export { GIVE_UP_COOLDOWN_SECONDS, GIVE_UP_VOTE_DURATION_MS };

export interface GiveUpVoteResult {
  status: GiveUpVoteStatus;
  game: PublicGameUpdate | null;
}

interface GiveUpVoteStored {
  initiatorId: string;
  startedAtMs: number;
  expiresAtMs: number;
  yesVoterIds: string[];
}

function toPublicVote(
  stored: GiveUpVoteStored,
  neededYes: number,
): GiveUpVotePublic {
  return {
    initiatorId: stored.initiatorId,
    startedAtMs: stored.startedAtMs,
    expiresAtMs: stored.expiresAtMs,
    yesVoterIds: [...stored.yesVoterIds],
    neededYes,
  };
}

function neededYesCount(activeCount: number) {
  return Math.max(activeCount - 1, 1);
}

async function getStoredVote(gameId: string): Promise<GiveUpVoteStored | null> {
  const redis = await getRedisClient();
  if (!redis) {
    return null;
  }

  try {
    const raw = await withRedisTimeout(redis.get(gameGiveUpKey(gameId)), {
      label: `giveUp.get:${gameId}`,
    });
    return raw ? (JSON.parse(raw) as GiveUpVoteStored) : null;
  } catch (error) {
    console.error("Redis give-up get failed", error);
    return null;
  }
}

async function setStoredVote(
  gameId: string,
  vote: GiveUpVoteStored,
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
    redis.set(gameGiveUpKey(gameId), JSON.stringify(vote), {
      EX: ttlSeconds,
    }),
    { label: `giveUp.set:${gameId}` },
  );
}

async function clearStoredVote(gameId: string): Promise<void> {
  const redis = await getRedisClient();
  if (!redis) {
    return;
  }

  try {
    await withRedisTimeout(redis.del([gameGiveUpKey(gameId)]), {
      label: `giveUp.clear:${gameId}`,
    });
  } catch (error) {
    console.error("Redis give-up clear failed", error);
  }
}

async function getCooldownUntilMs(gameId: string): Promise<number | null> {
  const redis = await getRedisClient();
  if (!redis) {
    return null;
  }

  try {
    const ttl = await withRedisTimeout(
      redis.ttl(gameGiveUpCooldownKey(gameId)),
      { label: `giveUp.cooldown.ttl:${gameId}` },
    );
    if (ttl <= 0) {
      return null;
    }
    return Date.now() + ttl * 1000;
  } catch (error) {
    console.error("Redis give-up cooldown ttl failed", error);
    return null;
  }
}

async function setCooldown(gameId: string): Promise<number> {
  const redis = await getRedisClient();
  if (!redis) {
    throw new GameServiceError("BAD_REQUEST", "Live sync requires Redis");
  }

  await withRedisTimeout(
    redis.set(gameGiveUpCooldownKey(gameId), "1", {
      EX: GIVE_UP_COOLDOWN_SECONDS,
    }),
    { label: `giveUp.cooldown.set:${gameId}` },
  );

  return Date.now() + GIVE_UP_COOLDOWN_SECONDS * 1000;
}

async function expireVoteIfNeeded(
  gameId: string,
  stored: GiveUpVoteStored | null,
): Promise<{ stored: GiveUpVoteStored | null; cooldownUntilMs: number | null }> {
  if (!stored) {
    return { stored: null, cooldownUntilMs: await getCooldownUntilMs(gameId) };
  }

  if (Date.now() <= stored.expiresAtMs) {
    return { stored, cooldownUntilMs: null };
  }

  await clearStoredVote(gameId);
  const cooldownUntilMs = await setCooldown(gameId);
  return { stored: null, cooldownUntilMs };
}

function assertActiveVoter(state: GameState, userId: string) {
  const player = state.players.find((entry) => entry.playerId === userId);
  if (!player) {
    throw new GameServiceError("FORBIDDEN", "You are not in this game");
  }
  if (player.bankrupt) {
    throw new GameServiceError("BAD_REQUEST", "Bankrupt players cannot vote");
  }
}

function resolveGiveUpWinner(
  state: GameState,
  yesVoterIds: string[],
): string | null {
  const active = getActivePlayers(state);
  const yesSet = new Set(yesVoterIds);
  const activeYes = active.filter((player) => yesSet.has(player.playerId));
  const needed = neededYesCount(active.length);

  if (activeYes.length < needed) {
    return null;
  }

  const holdouts = active.filter((player) => !yesSet.has(player.playerId));
  return holdouts[0]?.playerId ?? null;
}

async function loadInProgressGame(
  prisma: PrismaClient,
  gameId: string,
  userId: string,
): Promise<{ game: GameWithPlayers; state: GameState }> {
  const game = await prisma.game.findUnique({
    where: { id: gameId },
    include: gameWithPlayersInclude,
  });

  if (!game) {
    throw new GameServiceError("NOT_FOUND", "Game not found");
  }

  assertGameMember(game, userId);

  let hydrated = game;

  if (isRedisEnabled()) {
    const redisState = await getRedisGameState(gameId);
    if (redisState) {
      hydrated = {
        ...game,
        state: redisState as unknown as GameWithPlayers["state"],
      };
    } else if (game.state) {
      await warmRedisGameState(gameId, game.state as unknown as GameState);
    }
  }

  assertGameInProgress(hydrated);
  const state = normalizeGameState(parseGameState(hydrated.state));

  if (isGameFinished(state)) {
    throw new GameServiceError("BAD_REQUEST", "Game is over");
  }

  return { game: hydrated, state };
}

export async function getGiveUpVoteStatus(
  gameId: string,
): Promise<GiveUpVoteStatus> {
  if (!isRedisEnabled()) {
    return { vote: null, cooldownUntilMs: null };
  }

  const stored = await getStoredVote(gameId);
  const { stored: active, cooldownUntilMs } = await expireVoteIfNeeded(
    gameId,
    stored,
  );

  if (!active) {
    return { vote: null, cooldownUntilMs };
  }

  // neededYes is recomputed by callers with live state; use stored voter count + 1 as display fallback
  const neededYes = Math.max(active.yesVoterIds.length, 1);
  return {
    vote: toPublicVote(active, neededYes),
    cooldownUntilMs: null,
  };
}

export async function getGiveUpVoteStatusForGame(
  prisma: PrismaClient,
  gameId: string,
  userId: string,
): Promise<GiveUpVoteStatus> {
  if (!isRedisEnabled()) {
    return { vote: null, cooldownUntilMs: null };
  }

  try {
    const { state } = await loadInProgressGame(prisma, gameId, userId);
    const stored = await getStoredVote(gameId);
    const { stored: active, cooldownUntilMs } = await expireVoteIfNeeded(
      gameId,
      stored,
    );

    if (!active) {
      return { vote: null, cooldownUntilMs };
    }

    const neededYes = neededYesCount(getActivePlayers(state).length);
    return {
      vote: toPublicVote(active, neededYes),
      cooldownUntilMs: null,
    };
  } catch {
    return getGiveUpVoteStatus(gameId);
  }
}

async function finishByGiveUp(
  prisma: PrismaClient,
  game: GameWithPlayers,
  state: GameState,
  winnerId: string,
): Promise<PublicGameUpdate> {
  const finished = forceFinishGame(state, winnerId, "give_up");
  await clearStoredVote(game.id);
  const updated = await persistGameCheckpoint(prisma, game, finished);
  return serializePublicGame(updated);
}

export async function startGiveUpVote(
  prisma: PrismaClient,
  gameId: string,
  userId: string,
): Promise<GiveUpVoteResult> {
  if (!isRedisEnabled()) {
    throw new GameServiceError(
      "BAD_REQUEST",
      "Give-up votes require Redis live sync",
    );
  }

  return withGameLock(gameId, async () => {
    const { game, state } = await loadInProgressGame(prisma, gameId, userId);
    assertActiveVoter(state, userId);

    const active = getActivePlayers(state);
    if (active.length < 2) {
      throw new GameServiceError("BAD_REQUEST", "Not enough players to give up");
    }

    const stored = await getStoredVote(gameId);
    const { stored: activeVote, cooldownUntilMs } = await expireVoteIfNeeded(
      gameId,
      stored,
    );

    if (activeVote) {
      throw new GameServiceError("BAD_REQUEST", "A give-up vote is already open");
    }

    if (cooldownUntilMs && cooldownUntilMs > Date.now()) {
      throw new GameServiceError(
        "BAD_REQUEST",
        "Give-up vote is on cooldown",
      );
    }

    // Two players: caller's yes immediately ends the game.
    if (active.length === 2) {
      const winner = active.find((player) => player.playerId !== userId);
      if (!winner) {
        throw new GameServiceError("BAD_REQUEST", "Could not resolve winner");
      }

      const gameUpdate = await finishByGiveUp(
        prisma,
        game,
        state,
        winner.playerId,
      );
      return {
        status: { vote: null, cooldownUntilMs: null },
        game: gameUpdate,
      };
    }

    const now = Date.now();
    const vote: GiveUpVoteStored = {
      initiatorId: userId,
      startedAtMs: now,
      expiresAtMs: now + GIVE_UP_VOTE_DURATION_MS,
      yesVoterIds: [userId],
    };

    await setStoredVote(gameId, vote);
    const neededYes = neededYesCount(active.length);

    return {
      status: {
        vote: toPublicVote(vote, neededYes),
        cooldownUntilMs: null,
      },
      game: null,
    };
  });
}

export async function castGiveUpYes(
  prisma: PrismaClient,
  gameId: string,
  userId: string,
): Promise<GiveUpVoteResult> {
  if (!isRedisEnabled()) {
    throw new GameServiceError(
      "BAD_REQUEST",
      "Give-up votes require Redis live sync",
    );
  }

  return withGameLock(gameId, async () => {
    const { game, state } = await loadInProgressGame(prisma, gameId, userId);
    assertActiveVoter(state, userId);

    const stored = await getStoredVote(gameId);
    const { stored: activeVote, cooldownUntilMs } = await expireVoteIfNeeded(
      gameId,
      stored,
    );

    if (!activeVote) {
      return {
        status: { vote: null, cooldownUntilMs },
        game: null,
      };
    }

    if (activeVote.yesVoterIds.includes(userId)) {
      const neededYes = neededYesCount(getActivePlayers(state).length);
      return {
        status: {
          vote: toPublicVote(activeVote, neededYes),
          cooldownUntilMs: null,
        },
        game: null,
      };
    }

    const nextVote: GiveUpVoteStored = {
      ...activeVote,
      yesVoterIds: [...activeVote.yesVoterIds, userId],
    };

    const winnerId = resolveGiveUpWinner(state, nextVote.yesVoterIds);
    if (winnerId) {
      const gameUpdate = await finishByGiveUp(prisma, game, state, winnerId);
      return {
        status: { vote: null, cooldownUntilMs: null },
        game: gameUpdate,
      };
    }

    await setStoredVote(gameId, nextVote);
    const neededYes = neededYesCount(getActivePlayers(state).length);

    return {
      status: {
        vote: toPublicVote(nextVote, neededYes),
        cooldownUntilMs: null,
      },
      game: null,
    };
  });
}
