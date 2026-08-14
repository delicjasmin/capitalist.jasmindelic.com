import { getSpaceById, UNMORTGAGE_INTEREST } from "@repo/shared";
import {
  EMPTY_AUDIT_CARD_COUNTS,
  type GameState,
  type TradeOffer,
} from "@repo/types";
import { getPlayerProperties, ownsProperty } from "./properties";
import { transferCash } from "./rent";
import { cloneState, getCurrentPlayer, updatePlayer } from "./state";

function computeMortgageInterest(spaceId: string): number {
  const space = getSpaceById(spaceId);

  if (!space?.price) {
    return 0;
  }

  return Math.ceil(Math.floor(space.price / 2) * UNMORTGAGE_INTEREST);
}

function getAuditCardCounts(state: GameState, playerId: string) {
  return state.auditCards[playerId] ?? { ...EMPTY_AUDIT_CARD_COUNTS };
}

function transferAuditCardsBetweenPlayers(
  state: GameState,
  fromPlayerId: string,
  toPlayerId: string,
  counts: { wildcard: number; bailout_fund: number },
): GameState {
  const fromCounts = getAuditCardCounts(state, fromPlayerId);
  const fromInventory = state.auditCardInventory[fromPlayerId] ?? {
    wildcard: [],
    bailout_fund: [],
  };

  if (
    fromCounts.wildcard < counts.wildcard ||
    fromCounts.bailout_fund < counts.bailout_fund
  ) {
    throw new Error("Not enough audit cards for trade");
  }

  if (
    fromInventory.wildcard.length < counts.wildcard ||
    fromInventory.bailout_fund.length < counts.bailout_fund
  ) {
    throw new Error("Audit card inventory mismatch");
  }

  let next = cloneState(state);
  const toCounts = getAuditCardCounts(next, toPlayerId);
  const toInventory = next.auditCardInventory[toPlayerId] ?? {
    wildcard: [],
    bailout_fund: [],
  };

  const wildcardTransferred = fromInventory.wildcard.slice(-counts.wildcard);
  const bailoutFundTransferred = fromInventory.bailout_fund.slice(
    -counts.bailout_fund,
  );

  next.auditCardInventory[fromPlayerId] = {
    wildcard: fromInventory.wildcard.slice(0, -counts.wildcard),
    bailout_fund: fromInventory.bailout_fund.slice(0, -counts.bailout_fund),
  };
  next.auditCardInventory[toPlayerId] = {
    wildcard: [...toInventory.wildcard, ...wildcardTransferred],
    bailout_fund: [...toInventory.bailout_fund, ...bailoutFundTransferred],
  };

  next.auditCards[fromPlayerId] = {
    wildcard: fromCounts.wildcard - counts.wildcard,
    bailout_fund: fromCounts.bailout_fund - counts.bailout_fund,
  };
  next.auditCards[toPlayerId] = {
    wildcard: toCounts.wildcard + counts.wildcard,
    bailout_fund: toCounts.bailout_fund + counts.bailout_fund,
  };

  if (
    next.auditCards[fromPlayerId]!.wildcard === 0 &&
    next.auditCards[fromPlayerId]!.bailout_fund === 0
  ) {
    delete next.auditCards[fromPlayerId];
    delete next.auditCardInventory[fromPlayerId];
  }

  return next;
}

function validateTradeAssets(
  state: GameState,
  playerId: string,
  cash: number,
  properties: string[],
  auditCards: { wildcard: number; bailout_fund: number },
): string | null {
  const player = state.players.find((entry) => entry.playerId === playerId);

  if (!player || player.bankrupt) {
    return "Invalid player";
  }

  if (cash < 0 || cash > player.cash) {
    return "Invalid cash amount";
  }

  const ownedCards = getAuditCardCounts(state, playerId);

  if (auditCards.wildcard < 0 || auditCards.bailout_fund < 0) {
    return "Invalid audit card count";
  }

  if (
    auditCards.wildcard > ownedCards.wildcard ||
    auditCards.bailout_fund > ownedCards.bailout_fund
  ) {
    return "Not enough audit cards";
  }

  for (const spaceId of properties) {
    if (!ownsProperty(state, playerId, spaceId)) {
      const space = getSpaceById(spaceId);
      return `You do not own ${space?.name ?? spaceId}`;
    }

    if ((state.buildings[spaceId] ?? 0) > 0) {
      return "Sell buildings before trading property";
    }
  }

  return null;
}

function computeMortgageAssumeCost(
  state: GameState,
  properties: string[],
): number {
  let total = 0;

  for (const spaceId of properties) {
    if (state.mortgaged[spaceId]) {
      total += computeMortgageInterest(spaceId);
    }
  }

  return total;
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

  const fromAuditCards = offer.fromAuditCards ?? { ...EMPTY_AUDIT_CARD_COUNTS };
  const toAuditCards = offer.toAuditCards ?? { ...EMPTY_AUDIT_CARD_COUNTS };

  const fromError = validateTradeAssets(
    state,
    fromPlayerId,
    offer.fromCash,
    offer.fromProperties,
    fromAuditCards,
  );

  if (fromError) {
    throw new Error(fromError);
  }

  const toError = validateTradeAssets(
    state,
    offer.toPlayerId,
    offer.toCash,
    offer.toProperties,
    toAuditCards,
  );

  if (toError) {
    throw new Error(toError);
  }

  const recipientAssumeCost = computeMortgageAssumeCost(
    state,
    offer.fromProperties,
  );
  const proposerAssumeCost = computeMortgageAssumeCost(
    state,
    offer.toProperties,
  );

  if (offer.toCash + toPlayer.cash < recipientAssumeCost) {
    throw new Error("Recipient cannot cover mortgaged property interest");
  }

  const proposer = state.players.find(
    (player) => player.playerId === fromPlayerId,
  );

  if (!proposer) {
    throw new Error("Invalid trade proposer");
  }

  if (proposer.cash + offer.toCash < proposerAssumeCost) {
    throw new Error(
      "You cannot cover mortgaged property interest you would receive",
    );
  }

  const next = cloneState(state);
  next.tradeDraft = null;
  next.pendingTrade = {
    fromPlayerId,
    toPlayerId: offer.toPlayerId,
    fromCash: offer.fromCash,
    toCash: offer.toCash,
    fromProperties: [...offer.fromProperties],
    toProperties: [...offer.toProperties],
    fromAuditCards: { ...fromAuditCards },
    toAuditCards: { ...toAuditCards },
  };

  return next;
}

export function draftTrade(
  state: GameState,
  actorId: string,
  toPlayerId: string,
): GameState {
  if (state.pendingTrade) {
    throw new Error("A trade is already pending");
  }

  if (state.phase !== "roll" && state.phase !== "turn_end") {
    throw new Error("Cannot start a trade now");
  }

  const current = getCurrentPlayer(state);
  if (current.playerId !== actorId || current.bankrupt) {
    throw new Error("Not your turn");
  }

  if (actorId === toPlayerId) {
    throw new Error("Cannot trade with yourself");
  }

  const target = state.players.find((player) => player.playerId === toPlayerId);
  if (!target || target.bankrupt) {
    throw new Error("Invalid trade partner");
  }

  const next = cloneState(state);
  next.tradeDraft = { fromPlayerId: actorId, toPlayerId };
  return next;
}

export function counterOffer(state: GameState, actorId: string): GameState {
  const trade = state.pendingTrade;

  if (!trade) {
    throw new Error("No trade to counter");
  }

  if (actorId !== trade.toPlayerId) {
    throw new Error("Only the recipient can counter a trade");
  }

  const recipient = state.players.find((player) => player.playerId === actorId);

  if (!recipient || recipient.bankrupt) {
    throw new Error("Invalid trade partner");
  }

  const next = cloneState(state);
  next.pendingTrade = null;
  next.tradeDraft = {
    fromPlayerId: actorId,
    toPlayerId: trade.fromPlayerId,
    isCounter: true,
  };
  return next;
}

export function acceptTrade(state: GameState, actorId: string): GameState {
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
    trade.fromAuditCards,
  );

  if (fromError) {
    throw new Error(fromError);
  }

  const toError = validateTradeAssets(
    state,
    trade.toPlayerId,
    trade.toCash,
    trade.toProperties,
    trade.toAuditCards,
  );

  if (toError) {
    throw new Error(toError);
  }

  const recipientInterest = computeMortgageAssumeCost(
    state,
    trade.fromProperties,
  );
  const proposerInterest = computeMortgageAssumeCost(state, trade.toProperties);

  const recipient = state.players.find((p) => p.playerId === trade.toPlayerId);
  const proposer = state.players.find((p) => p.playerId === trade.fromPlayerId);

  if (!recipient || !proposer) {
    throw new Error("Invalid trade participants");
  }

  if (recipient.cash + trade.toCash < recipientInterest) {
    throw new Error("Recipient cannot cover mortgaged property interest");
  }

  if (proposer.cash + trade.fromCash < proposerInterest) {
    throw new Error("Proposer cannot cover mortgaged property interest");
  }

  let next = cloneState(state);

  if (trade.fromCash > 0) {
    next = transferCash(
      next,
      trade.fromPlayerId,
      trade.toPlayerId,
      trade.fromCash,
    );
  }

  if (trade.toCash > 0) {
    next = transferCash(
      next,
      trade.toPlayerId,
      trade.fromPlayerId,
      trade.toCash,
    );
  }

  for (const spaceId of trade.fromProperties) {
    next.ownership[spaceId] = trade.toPlayerId;
  }

  for (const spaceId of trade.toProperties) {
    next.ownership[spaceId] = trade.fromPlayerId;
  }

  if (recipientInterest > 0) {
    const updatedRecipient = next.players.find(
      (player) => player.playerId === trade.toPlayerId,
    )!;

    if (updatedRecipient.cash < recipientInterest) {
      throw new Error("Recipient cannot cover mortgaged property interest");
    }

    next = updatePlayer(next, trade.toPlayerId, {
      cash: updatedRecipient.cash - recipientInterest,
    });
  }

  if (proposerInterest > 0) {
    const updatedProposer = next.players.find(
      (player) => player.playerId === trade.fromPlayerId,
    )!;

    if (updatedProposer.cash < proposerInterest) {
      throw new Error("Proposer cannot cover mortgaged property interest");
    }

    next = updatePlayer(next, trade.fromPlayerId, {
      cash: updatedProposer.cash - proposerInterest,
    });
  }

  if (
    trade.fromAuditCards.wildcard > 0 ||
    trade.fromAuditCards.bailout_fund > 0
  ) {
    next = transferAuditCardsBetweenPlayers(
      next,
      trade.fromPlayerId,
      trade.toPlayerId,
      trade.fromAuditCards,
    );
  }

  if (trade.toAuditCards.wildcard > 0 || trade.toAuditCards.bailout_fund > 0) {
    next = transferAuditCardsBetweenPlayers(
      next,
      trade.toPlayerId,
      trade.fromPlayerId,
      trade.toAuditCards,
    );
  }

  next.pendingTrade = null;
  next.tradeDraft = null;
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
  next.tradeDraft = null;
  return next;
}

export function cancelTrade(state: GameState, actorId: string): GameState {
  if (state.tradeDraft && !state.pendingTrade) {
    const draft = state.tradeDraft;
    const canCancel =
      actorId === draft.fromPlayerId ||
      (draft.isCounter === true && actorId === draft.toPlayerId);

    if (!canCancel) {
      throw new Error("Only the proposer can cancel a trade draft");
    }

    const next = cloneState(state);
    next.tradeDraft = null;
    return next;
  }

  const trade = state.pendingTrade;

  if (!trade) {
    throw new Error("No trade to cancel");
  }

  if (actorId !== trade.fromPlayerId) {
    throw new Error("Only the proposer can cancel a trade");
  }

  const next = cloneState(state);
  next.pendingTrade = null;
  next.tradeDraft = null;
  return next;
}

export function getTradableProperties(
  state: GameState,
  playerId: string,
): string[] {
  return getPlayerProperties(state, playerId).filter((spaceId) => {
    return (state.buildings[spaceId] ?? 0) === 0;
  });
}

export { computeMortgageAssumeCost };
