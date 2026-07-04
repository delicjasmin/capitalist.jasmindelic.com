import { getSpaceById } from "@repo/shared";
import type { GameState, TradeOffer } from "@repo/types";
import { getPlayerProperties, ownsProperty } from "./properties";
import { transferCash } from "./rent";
import { cloneState } from "./state";

function validateTradeAssets(
  state: GameState,
  playerId: string,
  cash: number,
  properties: string[],
): string | null {
  const player = state.players.find((entry) => entry.playerId === playerId);

  if (!player || player.bankrupt) {
    return "Invalid player";
  }

  if (cash < 0 || cash > player.cash) {
    return "Invalid cash amount";
  }

  for (const spaceId of properties) {
    if (!ownsProperty(state, playerId, spaceId)) {
      return `You do not own ${spaceId}`;
    }

    if (state.mortgaged[spaceId]) {
      return "Cannot trade mortgaged properties";
    }

    if ((state.buildings[spaceId] ?? 0) > 0) {
      return "Sell buildings before trading property";
    }
  }

  return null;
}

export function proposeTrade(
  state: GameState,
  fromPlayerId: string,
  offer: Omit<TradeOffer, "fromPlayerId">,
): GameState {
  if (state.pendingTrade) {
    throw new Error("A trade is already pending");
  }

  if (fromPlayerId === offer.toPlayerId) {
    throw new Error("Cannot trade with yourself");
  }

  const toPlayer = state.players.find(
    (player) => player.playerId === offer.toPlayerId,
  );

  if (!toPlayer || toPlayer.bankrupt) {
    throw new Error("Invalid trade partner");
  }

  const fromError = validateTradeAssets(
    state,
    fromPlayerId,
    offer.fromCash,
    offer.fromProperties,
  );

  if (fromError) {
    throw new Error(fromError);
  }

  const toError = validateTradeAssets(
    state,
    offer.toPlayerId,
    offer.toCash,
    offer.toProperties,
  );

  if (toError) {
    throw new Error(toError);
  }

  const next = cloneState(state);
  next.pendingTrade = {
    fromPlayerId,
    toPlayerId: offer.toPlayerId,
    fromCash: offer.fromCash,
    toCash: offer.toCash,
    fromProperties: [...offer.fromProperties],
    toProperties: [...offer.toProperties],
  };

  return next;
}

export function acceptTrade(
  state: GameState,
  actorId: string,
): GameState {
  const trade = state.pendingTrade;

  if (!trade) {
    throw new Error("No trade to accept");
  }

  if (actorId !== trade.toPlayerId) {
    throw new Error("Only the recipient can accept a trade");
  }

  const fromError = validateTradeAssets(
    state,
    trade.fromPlayerId,
    trade.fromCash,
    trade.fromProperties,
  );

  if (fromError) {
    throw new Error(fromError);
  }

  const toError = validateTradeAssets(
    state,
    trade.toPlayerId,
    trade.toCash,
    trade.toProperties,
  );

  if (toError) {
    throw new Error(toError);
  }

  let next = cloneState(state);

  if (trade.fromCash > 0) {
    next = transferCash(next, trade.fromPlayerId, trade.toPlayerId, trade.fromCash);
  }

  if (trade.toCash > 0) {
    next = transferCash(next, trade.toPlayerId, trade.fromPlayerId, trade.toCash);
  }

  for (const spaceId of trade.fromProperties) {
    next.ownership[spaceId] = trade.toPlayerId;
  }

  for (const spaceId of trade.toProperties) {
    next.ownership[spaceId] = trade.fromPlayerId;
  }

  next.pendingTrade = null;
  return next;
}

export function rejectTrade(state: GameState, actorId: string): GameState {
  const trade = state.pendingTrade;

  if (!trade) {
    throw new Error("No trade to reject");
  }

  if (actorId !== trade.toPlayerId && actorId !== trade.fromPlayerId) {
    throw new Error("Not part of this trade");
  }

  const next = cloneState(state);
  next.pendingTrade = null;
  return next;
}

export function cancelTrade(state: GameState, actorId: string): GameState {
  const trade = state.pendingTrade;

  if (!trade) {
    throw new Error("No trade to cancel");
  }

  if (actorId !== trade.fromPlayerId) {
    throw new Error("Only the proposer can cancel a trade");
  }

  const next = cloneState(state);
  next.pendingTrade = null;
  return next;
}

export function getTradableProperties(
  state: GameState,
  playerId: string,
): string[] {
  return getPlayerProperties(state, playerId).filter((spaceId) => {
    const space = getSpaceById(spaceId);
    return (
      space &&
      !state.mortgaged[spaceId] &&
      (state.buildings[spaceId] ?? 0) === 0
    );
  });
}
