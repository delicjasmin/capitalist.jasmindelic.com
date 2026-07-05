import type { GameState, PendingDebt, PendingRent, TradeOffer, TurnPhase } from "@repo/types";
import { EMPTY_AUDIT_CARD_COUNTS } from "@repo/types";
import { releaseBankruptPlayerAssets } from "./bankruptcy";
import { isInJail } from "./jail";
import { cloneState } from "./state";

export function getActivePlayers(state: GameState) {
  return state.players.filter((player) => !player.bankrupt);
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
    next.pendingDebtQueue = [];
    next.resumePhase = null;
    next.goRace = null;
    return next;
  }

  if (activePlayers.length === 0) {
    next = cloneState(next);
    next.phase = "finished";
    return next;
  }

  return next;
}

export function isGameFinished(state: GameState): boolean {
  return state.phase === "finished" || state.winnerId !== null;
}

function migratePendingRent(state: GameState): PendingDebt[] {
  const legacy = (state as GameState & { pendingRent?: PendingRent | null }).pendingRent;

  if (!legacy) {
    return state.pendingDebtQueue ?? [];
  }

  const debtorId = state.players[state.currentTurnIndex]?.playerId ?? "";

  return [
    {
      debtorId,
      creditorId: legacy.ownerId,
      amount: legacy.amount,
      reason: "rent",
      spaceId: legacy.spaceId,
    },
  ];
}

function normalizePhase(phase: TurnPhase | "rent_decision"): TurnPhase {
  if (phase === "rent_decision") {
    return "debt_decision";
  }

  return phase;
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
  const pendingDebtQueue =
    state.pendingDebtQueue?.length > 0
      ? state.pendingDebtQueue
      : migratePendingRent(state);

  const auction = state.auction
    ? {
        ...state.auction,
        passedPlayerIds: [...state.auction.passedPlayerIds],
        disqualifiedBidderIds: [...(state.auction.disqualifiedBidderIds ?? [])],
      }
    : null;

  const normalizedPhase = normalizePhase(state.phase as TurnPhase | "rent_decision");
  const currentPlayer = state.players[state.currentTurnIndex];
  const phase =
    currentPlayer &&
    isInJail(state, currentPlayer.playerId) &&
    normalizedPhase === "roll"
      ? "jail_decision"
      : normalizedPhase;

  return {
    ...state,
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
    pendingDebtQueue,
    resumePhase: state.resumePhase ?? null,
    auction,
    vaultPot: state.vaultPot ?? 0,
    goRace: state.goRace ?? null,
    eventSeq: state.eventSeq ?? 0,
    lastEvent: state.lastEvent ?? null,
    consecutiveDoubles: state.consecutiveDoubles ?? 0,
    winnerId: state.winnerId ?? null,
    phase,
  };
}
