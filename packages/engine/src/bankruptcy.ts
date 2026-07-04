import type { GameState } from "@repo/types";
import { returnAllBuildingsToBank } from "./buildings";
import { cloneState, updatePlayer } from "./state";

export function declareBankruptcy(
  state: GameState,
  playerId: string,
  creditorId: string | null,
): GameState {
  const player = state.players.find((entry) => entry.playerId === playerId);

  if (!player || player.bankrupt) {
    return state;
  }

  let next = cloneState(state);
  next = returnAllBuildingsToBank(next, playerId);

  const remainingCash = player.cash;

  const playerProperties = Object.entries(next.ownership).filter(
    ([, ownerId]) => ownerId === playerId,
  );

  const playerJailCards = next.jailCards[playerId] ?? { chance: 0, community: 0 };
  const playerInventory = next.jailCardInventory[playerId] ?? {
    chance: [],
    community: [],
  };

  if (creditorId) {
    for (const [spaceId] of playerProperties) {
      next.ownership[spaceId] = creditorId;
    }

    const creditorCards = next.jailCards[creditorId] ?? { chance: 0, community: 0 };
    next.jailCards[creditorId] = {
      chance: creditorCards.chance + playerJailCards.chance,
      community: creditorCards.community + playerJailCards.community,
    };

    const creditorInventory = next.jailCardInventory[creditorId] ?? {
      chance: [],
      community: [],
    };
    next.jailCardInventory[creditorId] = {
      chance: [...creditorInventory.chance, ...playerInventory.chance],
      community: [...creditorInventory.community, ...playerInventory.community],
    };
  } else {
    for (const [spaceId] of playerProperties) {
      delete next.ownership[spaceId];
      delete next.buildings[spaceId];
      delete next.mortgaged[spaceId];
    }
  }

  delete next.jailCards[playerId];
  delete next.jailCardInventory[playerId];
  delete next.jail[playerId];

  if (creditorId && remainingCash > 0) {
    next = updatePlayer(next, playerId, { cash: 0 });
    const creditor = next.players.find((entry) => entry.playerId === creditorId);
    if (creditor) {
      next = updatePlayer(next, creditorId, { cash: creditor.cash + remainingCash });
    }
  }

  next = updatePlayer(next, playerId, { bankrupt: true, cash: 0 });

  return next;
}

export function releaseBankruptPlayerAssets(state: GameState): GameState {
  let next = cloneState(state);
  const bankruptIds = new Set(
    next.players
      .filter((player) => player.bankrupt)
      .map((player) => player.playerId),
  );

  for (const playerId of bankruptIds) {
    next = returnAllBuildingsToBank(next, playerId);
  }

  for (const [spaceId, ownerId] of Object.entries(next.ownership)) {
    if (bankruptIds.has(ownerId)) {
      delete next.ownership[spaceId];
      delete next.buildings[spaceId];
      delete next.mortgaged[spaceId];
    }
  }

  for (const playerId of bankruptIds) {
    delete next.jail[playerId];
    delete next.jailCards[playerId];
    delete next.jailCardInventory[playerId];
  }

  return next;
}
