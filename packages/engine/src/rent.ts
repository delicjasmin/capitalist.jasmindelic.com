import { BOARD_SPACES } from "@repo/shared";
import type { GameState } from "@repo/types";
import { updatePlayer } from "./state";

function countOwnedInGroup(state: GameState, ownerId: string, group: string): number {
  return Object.entries(state.ownership).filter(([spaceId, playerId]) => {
    if (playerId !== ownerId) {
      return false;
    }

    const space = BOARD_SPACES.find((entry) => entry.id === spaceId);
    return space?.group === group;
  }).length;
}

export function computeRent(
  state: GameState,
  spaceId: string,
  ownerId: string,
): number {
  const space = BOARD_SPACES.find((entry) => entry.id === spaceId);

  if (!space) {
    throw new Error(`Unknown space: ${spaceId}`);
  }

  if (space.kind === "property") {
    return space.baseRent ?? 0;
  }

  if (space.kind === "railroad") {
    const ownedRailroads = countOwnedInGroup(state, ownerId, "railroad");
    return 25 * ownedRailroads;
  }

  if (space.kind === "utility") {
    const diceTotal = state.lastDiceRoll
      ? state.lastDiceRoll[0] + state.lastDiceRoll[1]
      : 0;
    const ownedUtilities = countOwnedInGroup(state, ownerId, "utility");
    const multiplier = ownedUtilities >= 2 ? 10 : 4;
    return diceTotal * multiplier;
  }

  return 0;
}

export function transferCash(
  state: GameState,
  fromPlayerId: string,
  toPlayerId: string,
  amount: number,
): GameState {
  const payer = state.players.find((player) => player.playerId === fromPlayerId);
  const payee = state.players.find((player) => player.playerId === toPlayerId);

  if (!payer || !payee) {
    throw new Error("Invalid transfer participants");
  }

  const payerCash = payer.cash - amount;
  const payeeCash = payee.cash + amount;

  let next = updatePlayer(state, fromPlayerId, {
    cash: payerCash,
    bankrupt: payerCash < 0,
  });

  next = updatePlayer(next, toPlayerId, { cash: payeeCash });
  return next;
}

export function chargePlayer(
  state: GameState,
  playerId: string,
  amount: number,
): GameState {
  const player = state.players.find((entry) => entry.playerId === playerId);

  if (!player) {
    throw new Error(`Player not found: ${playerId}`);
  }

  const nextCash = player.cash - amount;
  return updatePlayer(state, playerId, {
    cash: nextCash,
    bankrupt: nextCash < 0,
  });
}

export function creditPlayer(
  state: GameState,
  playerId: string,
  amount: number,
): GameState {
  const player = state.players.find((entry) => entry.playerId === playerId);

  if (!player) {
    throw new Error(`Player not found: ${playerId}`);
  }

  return updatePlayer(state, playerId, { cash: player.cash + amount });
}
