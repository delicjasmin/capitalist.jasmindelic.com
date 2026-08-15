import type { AuctionState, GameState } from "@repo/types";
import { cloneState } from "./state";
import { finalizeTurnPhase } from "./debt";

function getOrderedEligible(state: GameState): string[] {
  return [...state.players]
    .filter((player) => !player.bankrupt)
    .sort((a, b) => a.seat - b.seat)
    .map((player) => player.playerId);
}

function getAuctionOrder(state: GameState, initiatorId: string): string[] {
  const ordered = getOrderedEligible(state);
  const startIndex = ordered.indexOf(initiatorId);

  if (startIndex === -1) {
    return ordered;
  }

  return [
    ...ordered.slice(startIndex + 1),
    ...ordered.slice(0, startIndex + 1),
  ];
}

function getNextActiveBidder(
  state: GameState,
  auction: AuctionState,
  afterPlayerId: string,
  order: string[],
): string | null {
  const startIndex = order.indexOf(afterPlayerId);

  if (startIndex === -1) {
    return (
      order.find(
        (id) =>
          !auction.passedPlayerIds.includes(id) &&
          !auction.disqualifiedBidderIds.includes(id),
      ) ?? null
    );
  }

  for (let step = 1; step <= order.length; step += 1) {
    const candidate = order[(startIndex + step) % order.length]!;

    if (
      !auction.passedPlayerIds.includes(candidate) &&
      !auction.disqualifiedBidderIds.includes(candidate)
    ) {
      return candidate;
    }
  }

  return null;
}

function shouldFinishAuction(state: GameState, auction: AuctionState): boolean {
  const order = getAuctionOrder(state, auction.initiatorId);
  const remaining = order.filter(
    (id) =>
      !auction.passedPlayerIds.includes(id) &&
      !auction.disqualifiedBidderIds.includes(id),
  );

  if (remaining.length === 0) {
    return true;
  }

  if (
    remaining.length === 1 &&
    auction.highBidderId &&
    remaining[0] === auction.highBidderId
  ) {
    return true;
  }

  return (
    auction.passedPlayerIds.length + auction.disqualifiedBidderIds.length >=
    order.length
  );
}

function finishAuction(state: GameState): GameState {
  const auction = state.auction;

  if (!auction) {
    return state;
  }

  let next = cloneState(state);
  const spaceId = auction.spaceId;
  const order = getAuctionOrder(next, auction.initiatorId);

  if (
    auction.highBidderId &&
    auction.highBid > 0 &&
    !auction.passedPlayerIds.includes(auction.highBidderId) &&
    !auction.disqualifiedBidderIds.includes(auction.highBidderId)
  ) {
    const winner = next.players.find(
      (player) => player.playerId === auction.highBidderId,
    );

    if (winner && winner.cash >= auction.highBid) {
      next.players = next.players.map((player) =>
        player.playerId === auction.highBidderId
          ? { ...player, cash: player.cash - auction.highBid }
          : player,
      );
      next.ownership[spaceId] = auction.highBidderId;
      next.auction = null;
      next.pendingSpaceId = null;
      next.phase = "turn_end";
      return finalizeTurnPhase(next);
    }

    const disqualified = [
      ...auction.disqualifiedBidderIds,
      auction.highBidderId,
    ];
    const restarted: AuctionState = {
      ...auction,
      highBid: 0,
      highBidderId: null,
      disqualifiedBidderIds: disqualified,
      passedPlayerIds: [],
    };

    const nextBidder = getNextActiveBidder(
      next,
      restarted,
      auction.initiatorId,
      order,
    );

    if (!nextBidder || shouldFinishAuction(next, restarted)) {
      next.auction = null;
      next.pendingSpaceId = null;
      next.phase = "turn_end";
      return finalizeTurnPhase(next);
    }

    next.auction = { ...restarted, activeBidderId: nextBidder };
    next.phase = "auction";
    return next;
  }

  next.auction = null;
  next.pendingSpaceId = null;
  next.phase = "turn_end";
  return finalizeTurnPhase(next);
}

export function startAuction(state: GameState, initiatorId: string): GameState {
  const spaceId = state.pendingSpaceId;

  if (!spaceId || state.phase !== "buy_decision") {
    throw new Error("No property available to auction");
  }

  const order = getAuctionOrder(state, initiatorId);

  if (order.length === 0) {
    throw new Error("No players available to auction");
  }

  const next = cloneState(state);
  next.phase = "auction";
  next.auction = {
    spaceId,
    highBid: 0,
    highBidderId: null,
    passedPlayerIds: [],
    disqualifiedBidderIds: [],
    activeBidderId: order[0]!,
    initiatorId,
  };

  return next;
}

export function auctionBid(
  state: GameState,
  actorId: string,
  amount: number,
): GameState {
  const auction = state.auction;

  if (!auction || state.phase !== "auction") {
    throw new Error("No auction in progress");
  }

  if (auction.activeBidderId !== actorId) {
    throw new Error("Not your turn to bid");
  }

  if (amount <= auction.highBid) {
    throw new Error("Bid must exceed the current high bid");
  }

  if (auction.highBid === 0 && amount < 1) {
    throw new Error("Opening bid must be at least $1");
  }

  const bidder = state.players.find((player) => player.playerId === actorId);

  if (!bidder || bidder.cash < amount) {
    throw new Error("Insufficient cash for this bid");
  }

  let next = cloneState(state);
  const order = getAuctionOrder(next, auction.initiatorId);
  next.auction = {
    ...auction,
    highBid: amount,
    highBidderId: actorId,
    passedPlayerIds: auction.passedPlayerIds.filter((id) => id !== actorId),
  };

  const nextBidder = getNextActiveBidder(next, next.auction, actorId, order);

  if (!nextBidder || shouldFinishAuction(next, next.auction)) {
    return finishAuction(next);
  }

  next.auction.activeBidderId = nextBidder;
  return next;
}

export function auctionPass(state: GameState, actorId: string): GameState {
  const auction = state.auction;

  if (!auction || state.phase !== "auction") {
    throw new Error("No auction in progress");
  }

  if (auction.activeBidderId !== actorId) {
    throw new Error("Not your turn to bid");
  }

  let next = cloneState(state);
  const order = getAuctionOrder(next, auction.initiatorId);
  next.auction = {
    ...auction,
    passedPlayerIds: [...new Set([...auction.passedPlayerIds, actorId])],
  };

  if (shouldFinishAuction(next, next.auction)) {
    return finishAuction(next);
  }

  const nextBidder = getNextActiveBidder(next, next.auction, actorId, order);

  if (!nextBidder) {
    return finishAuction(next);
  }

  next.auction.activeBidderId = nextBidder;
  return next;
}

export function isAuctionActor(state: GameState, actorId: string): boolean {
  return state.auction?.activeBidderId === actorId;
}

export { getAuctionOrder };
