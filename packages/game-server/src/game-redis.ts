import {
  getRedisClient,
  isRedisEnabled,
  withRedisLock,
  withRedisTimeout,
} from "@repo/redis";
import type { GameState } from "@repo/types";
import {
  GAME_STATE_TTL_SECONDS,
  gameGiveUpCooldownKey,
  gameGiveUpKey,
  gameLastPgSaveKey,
  gameLockKey,
  gameRematchKey,
  gameStateKey,
} from "./game-persistence";

export async function getRedisGameState(
  gameId: string,
): Promise<GameState | null> {
  const redis = await getRedisClient();

  if (!redis) {
    return null;
  }

  try {
    const raw = await withRedisTimeout(redis.get(gameStateKey(gameId)), {
      label: `game.get:${gameId}`,
    });
    return raw ? (JSON.parse(raw) as GameState) : null;
  } catch (error) {
    console.error("Redis game get failed", error);
    return null;
  }
}

export async function setRedisGameState(
  gameId: string,
  state: GameState,
): Promise<void> {
  const redis = await getRedisClient();

  if (!redis) {
    return;
  }

  try {
    await withRedisTimeout(
      redis.set(gameStateKey(gameId), JSON.stringify(state), {
        EX: GAME_STATE_TTL_SECONDS,
      }),
      { label: `game.set:${gameId}` },
    );
  } catch (error) {
    console.error("Redis game set failed", error);
  }
}

export async function getLastPgSaveMs(gameId: string): Promise<number> {
  const redis = await getRedisClient();

  if (!redis) {
    return 0;
  }

  try {
    const raw = await withRedisTimeout(redis.get(gameLastPgSaveKey(gameId)), {
      label: `game.lastPgSave.get:${gameId}`,
    });
    return raw ? Number.parseInt(raw, 10) : 0;
  } catch (error) {
    console.error("Redis lastPgSave get failed", error);
    return 0;
  }
}

export async function setLastPgSaveMs(
  gameId: string,
  timestampMs: number,
): Promise<void> {
  const redis = await getRedisClient();

  if (!redis) {
    return;
  }

  try {
    await withRedisTimeout(
      redis.set(gameLastPgSaveKey(gameId), String(timestampMs), {
        EX: GAME_STATE_TTL_SECONDS,
      }),
      { label: `game.lastPgSave.set:${gameId}` },
    );
  } catch (error) {
    console.error("Redis lastPgSave set failed", error);
  }
}

export async function clearRedisGame(gameId: string): Promise<void> {
  const redis = await getRedisClient();

  if (!redis) {
    return;
  }

  try {
    await withRedisTimeout(
      redis.del([
        gameStateKey(gameId),
        gameLastPgSaveKey(gameId),
        gameGiveUpKey(gameId),
        gameGiveUpCooldownKey(gameId),
        gameRematchKey(gameId),
      ]),
      { label: `game.clear:${gameId}` },
    );
  } catch (error) {
    console.error("Redis game clear failed", error);
  }
}

export async function warmRedisGameState(
  gameId: string,
  state: GameState,
  checkpointMs = Date.now(),
): Promise<void> {
  if (!isRedisEnabled()) {
    return;
  }

  await setRedisGameState(gameId, state);
  await setLastPgSaveMs(gameId, checkpointMs);
}

export async function withGameLock<T>(
  gameId: string,
  fn: () => Promise<T>,
): Promise<T> {
  return withRedisLock(gameLockKey(gameId), fn, { ttlSeconds: 15 });
}
