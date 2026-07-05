import type { GameState } from "@repo/types";
import {
  FREE_PARKING_ROBBERY_CHANCE,
  FREE_PARKING_ROBBERY_RATE,
} from "@repo/shared";
import { emitGameEvent } from "./events";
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

/** Transfer cash from player to the Free Parking pot. */
export function transferDebtPayment(
  state: GameState,
  playerId: string,
  amount: number,
): GameState {
  const player = state.players.find((entry) => entry.playerId === playerId);

  if (!player) {
    throw new Error(`Player not found: ${playerId}`);
  }

  let next = updatePlayer(state, playerId, { cash: player.cash - amount });
  next = addToFreeParkingPot(next, amount);
  return next;
}

export function resolveFreeParkingLanding(
  state: GameState,
  playerId: string,
): GameState {
  const robbed = Math.random() < FREE_PARKING_ROBBERY_CHANCE;

  if (robbed) {
    const player = state.players.find((entry) => entry.playerId === playerId);

    if (!player) {
      throw new Error(`Player not found: ${playerId}`);
    }

    const stolen = Math.floor(player.cash * FREE_PARKING_ROBBERY_RATE);

    if (stolen > 0) {
      let next = updatePlayer(state, playerId, { cash: player.cash - stolen });
      next = emitGameEvent(next, "free_parking_robbery", {
        playerId,
        amount: stolen,
      });
      return next;
    }

    return emitGameEvent(state, "free_parking_robbery", {
      playerId,
      amount: 0,
    });
  }

  return collectFreeParkingPot(state, playerId);
}

/** @deprecated Use tryChargeDebt from debt.ts */
export function chargeToPot(state: GameState, playerId: string, amount: number) {
  return transferDebtPayment(state, playerId, amount);
}
