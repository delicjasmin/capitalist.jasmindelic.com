import { CARD_DECKS, type GameState } from "@repo/types";
import { returnAllBuildingsToBank } from "./buildings";
import { returnHeldReleaseToDeck } from "./cards";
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

  if (creditorId) {
    for (const [spaceId] of playerProperties) {
      next.ownership[spaceId] = creditorId;
    }

    for (const deck of CARD_DECKS) {
      if (next.auditReleaseHolder[deck] === playerId) {
        next.auditReleaseHolder = {
          ...next.auditReleaseHolder,
          [deck]: creditorId,
        };
      }
    }
  } else {
    for (const [spaceId] of playerProperties) {
      delete next.ownership[spaceId];
      delete next.buildings[spaceId];
      delete next.mortgaged[spaceId];
    }

    for (const deck of CARD_DECKS) {
      if (next.auditReleaseHolder[deck] === playerId) {
        next = returnHeldReleaseToDeck(next, deck);
      }
    }
  }

  delete next.jail[playerId];

  if (creditorId && remainingCash > 0) {
    next = updatePlayer(next, playerId, { cash: 0 });
    const creditor = next.players.find((entry) => entry.playerId === creditorId);
    if (creditor) {
      next = updatePlayer(next, creditorId, {
        cash: creditor.cash + remainingCash,
      });
    }
  }

  next = updatePlayer(next, playerId, { bankrupt: true, cash: 0 });

  if (next.pendingTaxJail === playerId) {
    next.pendingTaxJail = null;
  }
  if (next.taxBribe?.playerId === playerId) {
    next.taxBribe = null;
  }
  delete next.loans[playerId];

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

    for (const deck of CARD_DECKS) {
      if (next.auditReleaseHolder[deck] === playerId) {
        next = returnHeldReleaseToDeck(next, deck);
      }
    }
  }

  return next;
}
