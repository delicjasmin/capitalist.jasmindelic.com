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

  const playerAuditCards = next.auditCards[playerId] ?? {
    wildcard: 0,
    bailout_fund: 0,
  };
  const playerInventory = next.auditCardInventory[playerId] ?? {
    wildcard: [],
    bailout_fund: [],
  };

  if (creditorId) {
    for (const [spaceId] of playerProperties) {
      next.ownership[spaceId] = creditorId;
    }

    const creditorCards = next.auditCards[creditorId] ?? {
      wildcard: 0,
      bailout_fund: 0,
    };
    next.auditCards[creditorId] = {
      wildcard: creditorCards.wildcard + playerAuditCards.wildcard,
      bailout_fund: creditorCards.bailout_fund + playerAuditCards.bailout_fund,
    };

    const creditorInventory = next.auditCardInventory[creditorId] ?? {
      wildcard: [],
      bailout_fund: [],
    };
    next.auditCardInventory[creditorId] = {
      wildcard: [...creditorInventory.wildcard, ...playerInventory.wildcard],
      bailout_fund: [
        ...creditorInventory.bailout_fund,
        ...playerInventory.bailout_fund,
      ],
    };
  } else {
    for (const [spaceId] of playerProperties) {
      delete next.ownership[spaceId];
      delete next.buildings[spaceId];
      delete next.mortgaged[spaceId];
    }
  }

  delete next.auditCards[playerId];
  delete next.auditCardInventory[playerId];
  delete next.jail[playerId];

  if (creditorId && remainingCash > 0) {
    next = updatePlayer(next, playerId, { cash: 0 });
    const creditor = next.players.find((entry) => entry.playerId === creditorId);
    if (creditor) {
      next = updatePlayer(next, creditorId, { cash: creditor.cash + remainingCash });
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
    delete next.auditCards[playerId];
    delete next.auditCardInventory[playerId];
  }

  return next;
}
