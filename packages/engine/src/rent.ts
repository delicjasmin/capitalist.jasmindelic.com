import { BOARD_SPACES, getPropertyMeta, railroadRent } from "@repo/shared";
import type { GameState } from "@repo/types";
import { ownsStreet } from "./properties";
import { updatePlayer } from "./state";

function countOwnedInGroup(
  state: GameState,
  ownerId: string,
  group: string,
): number {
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
  rentMultiplier = 1,
): number {
  const space = BOARD_SPACES.find((entry) => entry.id === spaceId);

  if (!space) {
    throw new Error(`Unknown space: ${spaceId}`);
  }

  if (state.mortgaged[spaceId]) {
    return 0;
  }

  if (space.kind === "property") {
    const meta = getPropertyMeta(spaceId);
    if (!meta) {
      throw new Error(`Missing property meta for ${spaceId}`);
    }

    const level = state.buildings[spaceId] ?? 0;
    const rentIndex = level === 5 ? 5 : level;
    const rent = meta.rents[rentIndex] ?? meta.rents[0];

    if (
      level === 0 &&
      space.group &&
      ownsStreet(state, ownerId, space.group)
    ) {
      return meta.rents[0] * 2;
    }

    return rent;
  }

  if (space.kind === "railroad") {
    const ownedRailroads = countOwnedInGroup(state, ownerId, "railroad");
    return railroadRent(ownedRailroads) * rentMultiplier;
  }

  if (space.kind === "utility") {
    const diceTotal = state.lastDiceRoll
      ? state.lastDiceRoll[0] + state.lastDiceRoll[1]
      : 0;
    const ownedUtilities = countOwnedInGroup(state, ownerId, "utility");
    const multiplier =
      rentMultiplier === 1 ? (ownedUtilities >= 2 ? 10 : 4) : rentMultiplier;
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
  const payer = state.players.find(
    (player) => player.playerId === fromPlayerId,
  );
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
