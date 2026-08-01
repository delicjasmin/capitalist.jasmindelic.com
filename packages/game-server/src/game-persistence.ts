import type { GameAction, GameState } from "@repo/types";
import { isGameFinished } from "@repo/engine";

export const PG_CHECKPOINT_DEBOUNCE_MS = 60_000;

const GAME_STATE_TTL_SECONDS = 60 * 60 * 24;

export function gameStateKey(gameId: string) {
  return `game:${gameId}:state`;
}

export function gameLastPgSaveKey(gameId: string) {
  return `game:${gameId}:last_pg_save_ms`;
}

export function gameLockKey(gameId: string) {
  return `game:${gameId}:lock`;
}

export function gameGiveUpKey(gameId: string) {
  return `game:${gameId}:give_up`;
}

export function gameGiveUpCooldownKey(gameId: string) {
  return `game:${gameId}:give_up:cooldown`;
}

export function gameRematchKey(gameId: string) {
  return `game:${gameId}:rematch`;
}

export function shouldPgCheckpoint(
  action: GameAction,
  after: GameState,
  lastPgSaveMs: number,
  nowMs = Date.now(),
): boolean {
  if (isGameFinished(after)) {
    return true;
  }

  if (
    action.type === "roll_dice" ||
    action.type === "debug_roll_dice" ||
    action.type === "end_turn" ||
    action.type === "advance_go_race" ||
    action.type === "finish_go_race"
  ) {
    return true;
  }

  return nowMs - lastPgSaveMs >= PG_CHECKPOINT_DEBOUNCE_MS;
}

export function shouldPgCheckpointOnReconcile(
  before: GameState,
  after: GameState,
): boolean {
  return (
    before.phase !== after.phase ||
    before.winnerId !== after.winnerId ||
    before.pendingDebtQueue.length !== after.pendingDebtQueue.length ||
    before.goRace?.stage !== after.goRace?.stage ||
    (before.goRace !== null) !== (after.goRace !== null) ||
    before.players.some(
      (player, index) => player.bankrupt !== after.players[index]?.bankrupt,
    )
  );
}

export { GAME_STATE_TTL_SECONDS };
