import { AUDIT_OFFICE_INDEX } from "@repo/shared";
import type { GameState } from "@repo/types";
import { cloneState } from "./state";

export function isInJail(state: GameState, playerId: string): boolean {
  return playerId in state.jail;
}

export function sendToJail(state: GameState, playerId: string): GameState {
  let next = cloneState(state);
  next.players = next.players.map((player) =>
    player.playerId === playerId
      ? { ...player, position: AUDIT_OFFICE_INDEX }
      : player,
  );
  next.jail[playerId] = { turns: 0 };
  next.pendingSpaceId = "audit-office";
  return next;
}

export function releaseFromJail(state: GameState, playerId: string): GameState {
  const next = cloneState(state);
  delete next.jail[playerId];
  return next;
}

export function incrementJailTurns(
  state: GameState,
  playerId: string,
): GameState {
  const next = cloneState(state);
  const current = next.jail[playerId];

  if (current) {
    next.jail[playerId] = { turns: current.turns + 1 };
  }

  return next;
}

export function getJailTurns(state: GameState, playerId: string): number {
  return state.jail[playerId]?.turns ?? 0;
}

export function mustPayJailFine(state: GameState, playerId: string): boolean {
  return getJailTurns(state, playerId) >= 3;
}
