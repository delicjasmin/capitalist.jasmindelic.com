import { getRedisClient, isRedisEnabled, withRedisLock } from "@repo/redis";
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

  const raw = await redis.get(gameStateKey(gameId));
  return raw ? (JSON.parse(raw) as GameState) : null;
}

export async function setRedisGameState(
  gameId: string,
  state: GameState,
): Promise<void> {
  const redis = await getRedisClient();

  if (!redis) {
    return;
  }

  await redis.set(gameStateKey(gameId), JSON.stringify(state), {
    EX: GAME_STATE_TTL_SECONDS,
  });
}

export async function getLastPgSaveMs(gameId: string): Promise<number> {
  const redis = await getRedisClient();

  if (!redis) {
    return 0;
  }

  const raw = await redis.get(gameLastPgSaveKey(gameId));
  return raw ? Number.parseInt(raw, 10) : 0;
}

export async function setLastPgSaveMs(
  gameId: string,
  timestampMs: number,
): Promise<void> {
  const redis = await getRedisClient();

  if (!redis) {
    return;
  }

  await redis.set(gameLastPgSaveKey(gameId), String(timestampMs), {
    EX: GAME_STATE_TTL_SECONDS,
  });
}

export async function clearRedisGame(gameId: string): Promise<void> {
  const redis = await getRedisClient();

  if (!redis) {
    return;
  }

  await redis.del([
    gameStateKey(gameId),
    gameLastPgSaveKey(gameId),
    gameGiveUpKey(gameId),
    gameGiveUpCooldownKey(gameId),
    gameRematchKey(gameId),
  ]);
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
