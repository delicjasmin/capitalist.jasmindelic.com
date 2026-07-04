import type { GameState, PlayerState } from "@repo/types";
import { returnAllBuildingsToBank } from "./buildings";
import { cloneState } from "./state";

export function getActivePlayers(state: GameState): PlayerState[] {
  return state.players.filter((player) => !player.bankrupt);
}

export function releaseBankruptPlayerAssets(state: GameState): GameState {
  let next = cloneState(state);
  const bankruptIds = new Set(
    next.players.filter((player) => player.bankrupt).map((player) => player.playerId),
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
    next.pendingCard = null;
    next.pendingTrade = null;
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
    ownership: state.ownership ?? {},
    buildings: state.buildings ?? {},
    mortgaged: state.mortgaged ?? {},
    houseSupply: state.houseSupply ?? 32,
    hotelSupply: state.hotelSupply ?? 12,
    jailCards: state.jailCards ?? {},
    jail: state.jail ?? {},
    chanceDeck: state.chanceDeck ?? [],
    communityDeck: state.communityDeck ?? [],
    pendingCard: state.pendingCard ?? null,
    pendingTrade: state.pendingTrade ?? null,
    pendingRent: state.pendingRent ?? null,
    auction: state.auction ?? null,
    freeParkingPot: state.freeParkingPot ?? 0,
    consecutiveDoubles: state.consecutiveDoubles ?? 0,
    winnerId: state.winnerId ?? null,
  };
}
