import type { GameState } from "@repo/types";
import { VAULT_ROBBERY_CHANCE, VAULT_ROBBERY_RATE } from "@repo/shared";
import { emitGameEvent } from "./events";
import { cloneState, updatePlayer } from "./state";

export function addToVaultPot(state: GameState, amount: number): GameState {
  if (amount <= 0) {
    return state;
  }

  const next = cloneState(state);
  next.vaultPot += amount;
  return next;
}

export function collectVaultPot(state: GameState, playerId: string): GameState {
  const pot = state.vaultPot;

  if (pot <= 0) {
    return state;
  }

  let next = cloneState(state);
  next.vaultPot = 0;
  const player = next.players.find((entry) => entry.playerId === playerId);

  if (player) {
    next = updatePlayer(next, playerId, { cash: player.cash + pot });
  }

  return next;
}

/** Transfer cash from player to The Vault pot. */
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
  next = addToVaultPot(next, amount);
  return next;
}

export function resolveVaultLanding(
  state: GameState,
  playerId: string,
): GameState {
  const robbed = Math.random() < VAULT_ROBBERY_CHANCE;

  if (robbed) {
    const player = state.players.find((entry) => entry.playerId === playerId);

    if (!player) {
      throw new Error(`Player not found: ${playerId}`);
    }

    const stolen = Math.floor(player.cash * VAULT_ROBBERY_RATE);

    if (stolen > 0) {
      let next = updatePlayer(state, playerId, { cash: player.cash - stolen });
      next = emitGameEvent(next, "vault_robbery", {
        playerId,
        amount: stolen,
      });
      return next;
    }

    return emitGameEvent(state, "vault_robbery", {
      playerId,
      amount: 0,
    });
  }

  return collectVaultPot(state, playerId);
}
