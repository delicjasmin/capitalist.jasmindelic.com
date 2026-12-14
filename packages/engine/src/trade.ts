import { getDeedById, mortgageAssumeInterest } from "@repo/shared";
import {
  CARD_DECKS,
  type AuditReleaseFlags,
  type GameState,
  type TradeOffer,
} from "@repo/types";
import { playerHoldsRelease } from "./cards";
import { transferCash } from "./rent";
import { cloneState, getCurrentPlayer, updatePlayer } from "./state";

function transferAuditReleaseBetweenPlayers(
  state: GameState,
  fromPlayerId: string,
  toPlayerId: string,
  flags: AuditReleaseFlags,
): GameState {
  let next = cloneState(state);

  for (const deck of CARD_DECKS) {
    if (!flags[deck]) {
      continue;
    }

    if (next.auditReleaseHolder[deck] !== fromPlayerId) {
      throw new Error("Not enough audit cards for trade");
    }

    next.auditReleaseHolder = {
      ...next.auditReleaseHolder,
      [deck]: toPlayerId,
    };
  }

  return next;
}

function tradeSideHasValue(
  cash: number,
  properties: string[],
  auditRelease: AuditReleaseFlags,
): boolean {
  return (
    cash > 0 ||
    properties.length > 0 ||
    auditRelease.wildcard ||
    auditRelease.bailout_fund
  );
}

function assertTwoSidedTrade(offer: {
  fromCash: number;
  toCash: number;
  fromProperties: string[];
  toProperties: string[];
  fromAuditRelease: AuditReleaseFlags;
  toAuditRelease: AuditReleaseFlags;
}): void {
  if (
    !tradeSideHasValue(
      offer.fromCash,
      offer.fromProperties,
      offer.fromAuditRelease,
    ) ||
    !tradeSideHasValue(offer.toCash, offer.toProperties, offer.toAuditRelease)
  ) {
    throw new Error("Both players must offer something");
  }
}

function validateTradeAssets(
  state: GameState,
  playerId: string,
  cash: number,
  properties: string[],
  auditRelease: AuditReleaseFlags,
): string | null {
  const player = state.players.find((entry) => entry.playerId === playerId);

  if (!player || player.bankrupt) {
    return "Invalid player";
  }

  if (cash < 0 || cash > player.cash) {
    return "Invalid cash amount";
  }

  if (
    (auditRelease.wildcard &&
      !playerHoldsRelease(state, playerId, "wildcard")) ||
    (auditRelease.bailout_fund &&
      !playerHoldsRelease(state, playerId, "bailout_fund"))
  ) {
    return "Not enough audit cards";
  }

  for (const spaceId of properties) {
    if (state.ownership[spaceId] !== playerId) {
      const space = getDeedById(spaceId);
      return `You do not own ${space?.name ?? spaceId}`;
    }

    if ((state.buildings[spaceId] ?? 0) > 0) {
      return "Sell buildings before trading property";
    }
  }

  return null;
}

export function computeMortgageAssumeCost(
  state: GameState,
  properties: string[],
): number {
  let total = 0;

  for (const spaceId of properties) {
    if (state.mortgaged[spaceId]) {
      const space = getDeedById(spaceId);
      if (space) total += mortgageAssumeInterest(space.price);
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

  const fromError = validateTradeAssets(
    state,
    fromPlayerId,
    offer.fromCash,
    offer.fromProperties,
    offer.fromAuditRelease,
  );

  if (fromError) {
    throw new Error(fromError);
  }

  const toError = validateTradeAssets(
    state,
    offer.toPlayerId,
    offer.toCash,
    offer.toProperties,
    offer.toAuditRelease,
  );

  if (toError) {
    throw new Error(toError);
  }

  assertTwoSidedTrade(offer);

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
    fromAuditRelease: { ...offer.fromAuditRelease },
    toAuditRelease: { ...offer.toAuditRelease },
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
  next.tradeDraft = { fromPlayerId: actorId, toPlayerId, isCounter: false };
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
    trade.fromAuditRelease,
  );

  if (fromError) {
    throw new Error(fromError);
  }

  const toError = validateTradeAssets(
    state,
    trade.toPlayerId,
    trade.toCash,
    trade.toProperties,
    trade.toAuditRelease,
  );

  if (toError) {
    throw new Error(toError);
  }

  assertTwoSidedTrade(trade);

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

  if (trade.fromAuditRelease.wildcard || trade.fromAuditRelease.bailout_fund) {
    next = transferAuditReleaseBetweenPlayers(
      next,
      trade.fromPlayerId,
      trade.toPlayerId,
      trade.fromAuditRelease,
    );
  }

  if (trade.toAuditRelease.wildcard || trade.toAuditRelease.bailout_fund) {
    next = transferAuditReleaseBetweenPlayers(
      next,
      trade.toPlayerId,
      trade.fromPlayerId,
      trade.toAuditRelease,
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

  if (actorId === trade.toPlayerId) {
    next.tradeDraft = {
      fromPlayerId: trade.fromPlayerId,
      toPlayerId: trade.toPlayerId,
      isCounter: false,
      prefilled: {
        toPlayerId: trade.toPlayerId,
        fromCash: trade.fromCash,
        toCash: trade.toCash,
        fromProperties: [...trade.fromProperties],
        toProperties: [...trade.toProperties],
        fromAuditRelease: { ...trade.fromAuditRelease },
        toAuditRelease: { ...trade.toAuditRelease },
      },
    };
    return next;
  }

  next.tradeDraft = null;
  return next;
}

export function cancelTrade(state: GameState, actorId: string): GameState {
  if (state.tradeDraft && !state.pendingTrade) {
    const draft = state.tradeDraft;
    const canCancel =
      actorId === draft.fromPlayerId ||
      (draft.isCounter && actorId === draft.toPlayerId);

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
