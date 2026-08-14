import type { FinishReason, GameState, TradeOffer } from "@repo/types";
import { EMPTY_AUDIT_CARD_COUNTS } from "@repo/types";
import { releaseBankruptPlayerAssets } from "./bankruptcy";
import { isInJail } from "./jail";
import { cloneState } from "./state";

export function getActivePlayers(state: GameState) {
  return state.players.filter((player) => !player.bankrupt);
}

function clearPendingTurnState(state: GameState): GameState {
  const next = cloneState(state);
  next.pendingSpaceId = null;
  next.pendingCard = null;
  next.pendingTrade = null;
  next.tradeDraft = null;
  next.pendingDebtQueue = [];
  next.resumePhase = null;
  next.goRace = null;
  next.salaryNegotiation = null;
  next.taxBribe = null;
  next.pendingTaxJail = null;
  next.loans = {};
  next.auction = null;
  return next;
}

/** Crown a winner and mark the game finished (bankruptcy or give-up). */
export function forceFinishGame(
  state: GameState,
  winnerId: string,
  finishReason: FinishReason,
): GameState {
  let next = clearPendingTurnState(state);
  next.winnerId = winnerId;
  next.finishReason = finishReason;
  next.phase = "finished";
  return next;
}

export function resolveGameEnd(state: GameState): GameState {
  if (state.phase === "finished" || state.winnerId !== null) {
    return state;
  }

  let next = releaseBankruptPlayerAssets(state);
  const activePlayers = getActivePlayers(next);

  if (activePlayers.length === 1) {
    return forceFinishGame(next, activePlayers[0]!.playerId, "last_standing");
  }

  if (activePlayers.length === 0) {
    next = cloneState(next);
    next.phase = "finished";
    next.finishReason = "last_standing";
    return next;
  }

  return next;
}

export function isGameFinished(state: GameState): boolean {
  return state.phase === "finished" || state.winnerId !== null;
}

function normalizeTrade(trade: TradeOffer | null): TradeOffer | null {
  if (!trade) {
    return null;
  }

  return {
    ...trade,
    fromProperties: [...trade.fromProperties],
    toProperties: [...trade.toProperties],
    fromAuditCards: trade.fromAuditCards ?? { ...EMPTY_AUDIT_CARD_COUNTS },
    toAuditCards: trade.toAuditCards ?? { ...EMPTY_AUDIT_CARD_COUNTS },
  };
}

export function normalizeGameState(state: GameState): GameState {
  const pendingDebtQueue = state.pendingDebtQueue ?? [];

  const auction = state.auction
    ? {
        ...state.auction,
        passedPlayerIds: [...state.auction.passedPlayerIds],
        disqualifiedBidderIds: [...(state.auction.disqualifiedBidderIds ?? [])],
      }
    : null;

  const normalizedPhase = state.phase;
  const currentPlayer = state.players[state.currentTurnIndex];
  const phase =
    currentPlayer &&
    isInJail(state, currentPlayer.playerId) &&
    normalizedPhase === "roll"
      ? "jail_decision"
      : normalizedPhase;

  return {
    ...state,
    players: state.players.map((player) => ({
      ...player,
      salaryRaisePercent: player.salaryRaisePercent ?? 0,
    })),
    ownership: state.ownership ?? {},
    buildings: state.buildings ?? {},
    mortgaged: state.mortgaged ?? {},
    houseSupply: state.houseSupply ?? 32,
    hotelSupply: state.hotelSupply ?? 12,
    auditCards: state.auditCards ?? {},
    auditCardInventory: state.auditCardInventory ?? {},
    jail: state.jail ?? {},
    wildcardDeck: state.wildcardDeck ?? [],
    bailoutFundDeck: state.bailoutFundDeck ?? [],
    pendingCard: state.pendingCard ?? null,
    pendingTrade: normalizeTrade(state.pendingTrade ?? null),
    tradeDraft: state.tradeDraft ?? null,
    pendingDebtQueue,
    resumePhase: state.resumePhase ?? null,
    auction,
    vaultPot: state.vaultPot ?? 0,
    goRace: state.goRace ?? null,
    salaryNegotiation: state.salaryNegotiation ?? null,
    taxBribe: state.taxBribe ?? null,
    pendingTaxJail: state.pendingTaxJail ?? null,
    loans: state.loans ?? {},
    eventSeq: state.eventSeq ?? 0,
    lastEvent: state.lastEvent ?? null,
    consecutiveDoubles: state.consecutiveDoubles ?? 0,
    winnerId: state.winnerId ?? null,
    finishReason: state.finishReason ?? null,
    lastActionType: state.lastActionType ?? null,
    phase,
  };
}
