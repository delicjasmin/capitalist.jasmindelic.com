import { getSpaceById, UNMORTGAGE_INTEREST } from "@repo/shared";
import { EMPTY_JAIL_CARD_COUNTS, type GameState, type TradeOffer } from "@repo/types";
import { addToFreeParkingPot } from "./free-parking";
import { getPlayerProperties, ownsProperty } from "./properties";
import { transferCash } from "./rent";
import { cloneState, updatePlayer } from "./state";

function computeMortgageInterest(spaceId: string): number {
  const space = getSpaceById(spaceId);

  if (!space?.price) {
    return 0;
  }

  return Math.ceil(Math.floor(space.price / 2) * UNMORTGAGE_INTEREST);
}

function getJailCardCounts(state: GameState, playerId: string) {
  return state.jailCards[playerId] ?? { ...EMPTY_JAIL_CARD_COUNTS };
}

function transferJailCardsBetweenPlayers(
  state: GameState,
  fromPlayerId: string,
  toPlayerId: string,
  counts: { chance: number; community: number },
): GameState {
  const fromCounts = getJailCardCounts(state, fromPlayerId);
  const fromInventory = state.jailCardInventory[fromPlayerId] ?? {
    chance: [],
    community: [],
  };

  if (fromCounts.chance < counts.chance || fromCounts.community < counts.community) {
    throw new Error("Not enough audit cards for trade");
  }

  if (
    fromInventory.chance.length < counts.chance ||
    fromInventory.community.length < counts.community
  ) {
    throw new Error("Audit card inventory mismatch");
  }

  let next = cloneState(state);
  const toCounts = getJailCardCounts(next, toPlayerId);
  const toInventory = next.jailCardInventory[toPlayerId] ?? {
    chance: [],
    community: [],
  };

  const chanceTransferred = fromInventory.chance.slice(-counts.chance);
  const communityTransferred = fromInventory.community.slice(-counts.community);

  next.jailCardInventory[fromPlayerId] = {
    chance: fromInventory.chance.slice(0, -counts.chance),
    community: fromInventory.community.slice(0, -counts.community),
  };
  next.jailCardInventory[toPlayerId] = {
    chance: [...toInventory.chance, ...chanceTransferred],
    community: [...toInventory.community, ...communityTransferred],
  };

  next.jailCards[fromPlayerId] = {
    chance: fromCounts.chance - counts.chance,
    community: fromCounts.community - counts.community,
  };
  next.jailCards[toPlayerId] = {
    chance: toCounts.chance + counts.chance,
    community: toCounts.community + counts.community,
  };

  if (
    next.jailCards[fromPlayerId]!.chance === 0 &&
    next.jailCards[fromPlayerId]!.community === 0
  ) {
    delete next.jailCards[fromPlayerId];
    delete next.jailCardInventory[fromPlayerId];
  }

  return next;
}

function validateTradeAssets(
  state: GameState,
  playerId: string,
  cash: number,
  properties: string[],
  jailCards: { chance: number; community: number },
): string | null {
  const player = state.players.find((entry) => entry.playerId === playerId);

  if (!player || player.bankrupt) {
    return "Invalid player";
  }

  if (cash < 0 || cash > player.cash) {
    return "Invalid cash amount";
  }

  const ownedCards = getJailCardCounts(state, playerId);

  if (jailCards.chance < 0 || jailCards.community < 0) {
    return "Invalid audit card count";
  }

  if (jailCards.chance > ownedCards.chance || jailCards.community > ownedCards.community) {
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

  const fromJailCards = offer.fromJailCards ?? { ...EMPTY_JAIL_CARD_COUNTS };
  const toJailCards = offer.toJailCards ?? { ...EMPTY_JAIL_CARD_COUNTS };

  const fromError = validateTradeAssets(
    state,
    fromPlayerId,
    offer.fromCash,
    offer.fromProperties,
    fromJailCards,
  );

  if (fromError) {
    throw new Error(fromError);
  }

  const toError = validateTradeAssets(
    state,
    offer.toPlayerId,
    offer.toCash,
    offer.toProperties,
    toJailCards,
  );

  if (toError) {
    throw new Error(toError);
  }

  const recipientAssumeCost = computeMortgageAssumeCost(state, offer.fromProperties);
  const proposerAssumeCost = computeMortgageAssumeCost(state, offer.toProperties);

  if (offer.toCash + toPlayer.cash < recipientAssumeCost) {
    throw new Error("Recipient cannot cover mortgaged property interest");
  }

  const proposer = state.players.find((player) => player.playerId === fromPlayerId);

  if (!proposer) {
    throw new Error("Invalid trade proposer");
  }

  if (proposer.cash + offer.toCash < proposerAssumeCost) {
    throw new Error("You cannot cover mortgaged property interest you would receive");
  }

  const next = cloneState(state);
  next.pendingTrade = {
    fromPlayerId,
    toPlayerId: offer.toPlayerId,
    fromCash: offer.fromCash,
    toCash: offer.toCash,
    fromProperties: [...offer.fromProperties],
    toProperties: [...offer.toProperties],
    fromJailCards: { ...fromJailCards },
    toJailCards: { ...toJailCards },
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
    trade.fromJailCards,
  );

  if (fromError) {
    throw new Error(fromError);
  }

  const toError = validateTradeAssets(
    state,
    trade.toPlayerId,
    trade.toCash,
    trade.toProperties,
    trade.toJailCards,
  );

  if (toError) {
    throw new Error(toError);
  }

  const recipientInterest = computeMortgageAssumeCost(state, trade.fromProperties);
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
    next = addToFreeParkingPot(next, recipientInterest);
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
    next = addToFreeParkingPot(next, proposerInterest);
  }

  if (trade.fromJailCards.chance > 0 || trade.fromJailCards.community > 0) {
    next = transferJailCardsBetweenPlayers(
      next,
      trade.fromPlayerId,
      trade.toPlayerId,
      trade.fromJailCards,
    );
  }

  if (trade.toJailCards.chance > 0 || trade.toJailCards.community > 0) {
    next = transferJailCardsBetweenPlayers(
      next,
      trade.toPlayerId,
      trade.fromPlayerId,
      trade.toJailCards,
    );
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
    return (state.buildings[spaceId] ?? 0) === 0;
  });
}

export { computeMortgageAssumeCost };
