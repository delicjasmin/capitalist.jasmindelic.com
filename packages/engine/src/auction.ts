import type { AuctionState, GameState } from "@repo/types";
import { cloneState } from "./state";
import { finalizeTurnPhase } from "./resolve";

function getOrderedEligible(state: GameState): string[] {
  return [...state.players]
    .filter((player) => !player.bankrupt)
    .sort((a, b) => a.seat - b.seat)
    .map((player) => player.playerId);
}

function getNextActiveBidder(
  state: GameState,
  auction: AuctionState,
  afterPlayerId: string,
): string | null {
  const ordered = getOrderedEligible(state);
  const startIndex = ordered.indexOf(afterPlayerId);

  if (startIndex === -1) {
    return ordered.find((id) => !auction.passedPlayerIds.includes(id)) ?? null;
  }

  for (let step = 1; step <= ordered.length; step += 1) {
    const candidate = ordered[(startIndex + step) % ordered.length]!;

    if (!auction.passedPlayerIds.includes(candidate)) {
      return candidate;
    }
  }

  return null;
}

function shouldFinishAuction(state: GameState, auction: AuctionState): boolean {
  const ordered = getOrderedEligible(state);
  const remaining = ordered.filter(
    (id) => !auction.passedPlayerIds.includes(id),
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

  return auction.passedPlayerIds.length >= ordered.length;
}

function finishAuction(state: GameState): GameState {
  const auction = state.auction;

  if (!auction) {
    return state;
  }

  let next = cloneState(state);
  const spaceId = auction.spaceId;

  if (
    auction.highBidderId &&
    auction.highBid > 0 &&
    !auction.passedPlayerIds.includes(auction.highBidderId)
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
    }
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

  const ordered = getOrderedEligible(state);

  if (ordered.length === 0) {
    throw new Error("No players available to auction");
  }

  const next = cloneState(state);
  next.phase = "auction";
  next.auction = {
    spaceId,
    highBid: 0,
    highBidderId: null,
    passedPlayerIds: [],
    activeBidderId: ordered[0]!,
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

  const bidder = state.players.find((player) => player.playerId === actorId);

  if (!bidder || bidder.cash < amount) {
    throw new Error("Insufficient cash for this bid");
  }

  let next = cloneState(state);
  next.auction = {
    ...auction,
    highBid: amount,
    highBidderId: actorId,
    passedPlayerIds: auction.passedPlayerIds.filter((id) => id !== actorId),
  };

  const nextBidder = getNextActiveBidder(next, next.auction, actorId);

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
  next.auction = {
    ...auction,
    passedPlayerIds: [...new Set([...auction.passedPlayerIds, actorId])],
  };

  if (shouldFinishAuction(next, next.auction)) {
    return finishAuction(next);
  }

  const nextBidder = getNextActiveBidder(next, next.auction, actorId);

  if (!nextBidder) {
    return finishAuction(next);
  }

  next.auction.activeBidderId = nextBidder;
  return next;
}

export function isAuctionActor(state: GameState, actorId: string): boolean {
  return state.auction?.activeBidderId === actorId;
}
