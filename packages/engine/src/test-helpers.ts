import { HOTEL_SUPPLY, HOUSE_SUPPLY } from "@repo/shared";
import type { GameState, PlayerState } from "@repo/types";
import type { HistorySnapshot } from "./game-history";

export function players(state: GameState): PlayerState[] {
  return state.players.map((player) => ({ ...player }));
}

export function withPlayer(
  state: GameState,
  playerId: string,
  patch: Partial<PlayerState>,
): GameState {
  return {
    ...state,
    players: state.players.map((player) =>
      player.playerId === playerId ? { ...player, ...patch } : player,
    ),
  };
}

export function atPosition(
  state: GameState,
  playerId: string,
  position: number,
): GameState {
  return withPlayer(state, playerId, { position });
}

export function baseSnapshot(
  overrides: Partial<HistorySnapshot> = {},
): HistorySnapshot {
  return {
    phase: "roll",
    ownership: {},
    cash: { a: 1500, b: 1500 },
    positions: { a: 0, b: 0 },
    jailed: { a: false, b: false },
    bankrupt: { a: false, b: false },
    salaryRaisePercent: { a: 0, b: 0 },
    negotiationSuccess: null,
    loans: { a: 0, b: 0 },
    vaultPot: 0,
    pendingCardId: null,
    pendingSpaceId: null,
    auctionActive: false,
    auctionSpaceId: null,
    auctionHighBid: 0,
    auctionHighBidderId: null,
    turnNumber: 1,
    currentTurnPlayerId: "a",
    buildings: {},
    mortgaged: {},
    eventSeq: 0,
    lastDiceRoll: null,
    goRaceBets: {},
    pendingTradeFrom: null,
    pendingTradeTo: null,
    tradeDraftFrom: null,
    tradeDraftIsCounter: false,
    taxBribeCaught: null,
    winnerId: null,
    ...overrides,
  };
}

export function minimalState(
  overrides: Omit<Partial<GameState>, "players"> & {
    players: Array<{
      playerId: string;
      seat: number;
      position: number;
      cash: number;
      bankrupt: boolean;
      salaryRaisePercent?: number;
    }>;
  },
): GameState {
  const { players: overridePlayers, ...rest } = overrides;
  return {
    ownership: {},
    buildings: {},
    mortgaged: {},
    houseSupply: HOUSE_SUPPLY,
    hotelSupply: HOTEL_SUPPLY,
    auditReleaseHolder: { wildcard: null, bailout_fund: null },
    jail: {},
    wildcardDeck: [],
    bailoutFundDeck: [],
    pendingCard: null,
    pendingTrade: null,
    tradeDraft: null,
    pendingDebtQueue: [],
    resumePhase: null,
    auction: null,
    vaultPot: 0,
    goRace: null,
    salaryNegotiation: null,
    taxBribe: null,
    pendingTaxJail: null,
    loans: {},
    eventSeq: 0,
    lastEvent: null,
    consecutiveDoubles: 0,
    turnNumber: 1,
    currentTurnIndex: 0,
    phase: "roll",
    pendingSpaceId: null,
    lastDiceRoll: null,
    winnerId: null,
    finishReason: null,
    lastActionType: null,
    ...rest,
    players: overridePlayers.map((player) => ({
      ...player,
      salaryRaisePercent: player.salaryRaisePercent ?? 0,
    })),
  };
}

export const historyPlayerNames = new Map([
  ["a", "Alice"],
  ["b", "Bob"],
]);
