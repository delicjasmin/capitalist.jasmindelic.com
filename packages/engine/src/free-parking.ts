import type { GameState } from "@repo/types";
import { cloneState, updatePlayer } from "./state";

export function addToFreeParkingPot(state: GameState, amount: number): GameState {
  if (amount <= 0) {
    return state;
  }

  const next = cloneState(state);
  next.freeParkingPot += amount;
  return next;
}

export function collectFreeParkingPot(
  state: GameState,
  playerId: string,
): GameState {
  const pot = state.freeParkingPot;

  if (pot <= 0) {
    return state;
  }

  let next = cloneState(state);
  next.freeParkingPot = 0;
  const player = next.players.find((entry) => entry.playerId === playerId);

  if (player) {
    next = updatePlayer(next, playerId, { cash: player.cash + pot });
  }

  return next;
}

/** Charge player and add money to the Free Parking jackpot. */
export function chargeToPot(state: GameState, playerId: string, amount: number) {
  const player = state.players.find((entry) => entry.playerId === playerId);

  if (!player) {
    throw new Error(`Player not found: ${playerId}`);
  }

  let next = updatePlayer(state, playerId, {
    cash: player.cash - amount,
    bankrupt: player.cash - amount < 0,
  });
  next = addToFreeParkingPot(next, amount);
  return next;
}
