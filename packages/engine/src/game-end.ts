import type { GameState, PlayerState } from "@repo/types";
import { cloneState } from "./state";

export function getActivePlayers(state: GameState): PlayerState[] {
  return state.players.filter((player) => !player.bankrupt);
}

export function releaseBankruptPlayerAssets(state: GameState): GameState {
  const next = cloneState(state);
  const bankruptIds = new Set(
    next.players.filter((player) => player.bankrupt).map((player) => player.playerId),
  );

  for (const [spaceId, ownerId] of Object.entries(next.ownership)) {
    if (bankruptIds.has(ownerId)) {
      delete next.ownership[spaceId];
    }
  }

  return next;
}

export function resolveGameEnd(state: GameState): GameState {
  if (state.phase === "finished" || state.winnerId !== null) {
    return state;
  }

  let next = releaseBankruptPlayerAssets(state);
  const activePlayers = getActivePlayers(next);

  if (activePlayers.length === 1) {
    next = cloneState(next);
    next.winnerId = activePlayers[0]!.playerId;
    next.phase = "finished";
    next.pendingSpaceId = null;
    return next;
  }

  return next;
}

export function isGameFinished(state: GameState): boolean {
  return state.phase === "finished" || state.winnerId !== null;
}

export function normalizeGameState(state: GameState): GameState {
  return {
    ...state,
    winnerId: state.winnerId ?? null,
  };
}
