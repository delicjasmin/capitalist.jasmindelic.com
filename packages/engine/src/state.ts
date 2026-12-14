import {
  BAILOUT_FUND_CARDS,
  WILDCARD_CARDS,
  createShuffledDeck,
  HOTEL_SUPPLY,
  HOUSE_SUPPLY,
} from "@repo/shared";
import type { GameState, PlayerState } from "@repo/types";
import { MAX_PLAYERS, MIN_PLAYERS, STARTING_CASH } from "@repo/shared";

export function createInitialState(playerIds: string[]): GameState {
  if (playerIds.length < MIN_PLAYERS || playerIds.length > MAX_PLAYERS) {
    throw new Error(`Game requires ${MIN_PLAYERS}-${MAX_PLAYERS} players`);
  }

  const uniqueIds = new Set(playerIds);
  if (uniqueIds.size !== playerIds.length) {
    throw new Error("Player IDs must be unique");
  }

  const players: PlayerState[] = playerIds.map((playerId, seat) => ({
    playerId,
    seat,
    position: 0,
    cash: STARTING_CASH,
    bankrupt: false,
    salaryRaisePercent: 0,
  }));

  return {
    players,
    ownership: {},
    buildings: {},
    mortgaged: {},
    houseSupply: HOUSE_SUPPLY,
    hotelSupply: HOTEL_SUPPLY,
    auditReleaseHolder: { wildcard: null, bailout_fund: null },
    jail: {},
    wildcardDeck: createShuffledDeck(WILDCARD_CARDS.length),
    bailoutFundDeck: createShuffledDeck(BAILOUT_FUND_CARDS.length),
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
    currentTurnIndex: 0,
    phase: "roll",
    lastDiceRoll: null,
    pendingSpaceId: null,
    turnNumber: 1,
    winnerId: null,
    finishReason: null,
    lastActionType: null,
  };
}

export function getCurrentPlayer(state: GameState): PlayerState {
  const player = state.players[state.currentTurnIndex];

  if (!player) {
    throw new Error("Invalid current turn index");
  }

  return player;
}

export function cloneState(state: GameState): GameState {
  return {
    ...state,
    players: state.players.map((player) => ({ ...player })),
    ownership: { ...state.ownership },
    buildings: { ...state.buildings },
    mortgaged: { ...state.mortgaged },
    auditReleaseHolder: { ...state.auditReleaseHolder },
    jail: { ...state.jail },
    wildcardDeck: [...state.wildcardDeck],
    bailoutFundDeck: [...state.bailoutFundDeck],
    pendingDebtQueue: state.pendingDebtQueue.map((debt) => ({ ...debt })),
    pendingTrade: state.pendingTrade
      ? {
          ...state.pendingTrade,
          fromProperties: [...state.pendingTrade.fromProperties],
          toProperties: [...state.pendingTrade.toProperties],
          fromAuditRelease: { ...state.pendingTrade.fromAuditRelease },
          toAuditRelease: { ...state.pendingTrade.toAuditRelease },
        }
      : null,
    tradeDraft: state.tradeDraft
      ? {
          ...state.tradeDraft,
          prefilled: state.tradeDraft.prefilled
            ? {
                ...state.tradeDraft.prefilled,
                fromProperties: [...state.tradeDraft.prefilled.fromProperties],
                toProperties: [...state.tradeDraft.prefilled.toProperties],
                fromAuditRelease: {
                  ...state.tradeDraft.prefilled.fromAuditRelease,
                },
                toAuditRelease: { ...state.tradeDraft.prefilled.toAuditRelease },
              }
            : undefined,
        }
      : null,
    auction: state.auction
      ? {
          ...state.auction,
          passedPlayerIds: [...state.auction.passedPlayerIds],
          disqualifiedBidderIds: [...state.auction.disqualifiedBidderIds],
        }
      : null,
    goRace: state.goRace
      ? {
          ...state.goRace,
          bets: { ...state.goRace.bets },
        }
      : null,
    salaryNegotiation: state.salaryNegotiation
      ? {
          ...state.salaryNegotiation,
          dice: state.salaryNegotiation.dice
            ? [...state.salaryNegotiation.dice]
            : null,
        }
      : null,
    taxBribe: state.taxBribe ? { ...state.taxBribe } : null,
    loans: { ...state.loans },
    lastEvent: state.lastEvent ? { ...state.lastEvent } : null,
    lastDiceRoll: state.lastDiceRoll ? [...state.lastDiceRoll] : null,
  };
}

export function updatePlayer(
  state: GameState,
  playerId: string,
  update: Partial<PlayerState>,
): GameState {
  const next = cloneState(state);
  const index = next.players.findIndex(
    (player) => player.playerId === playerId,
  );

  if (index === -1) {
    throw new Error(`Player not found: ${playerId}`);
  }

  const current = next.players[index];
  if (!current) {
    throw new Error(`Player not found: ${playerId}`);
  }

  next.players[index] = { ...current, ...update };
  return next;
}

export function getNextTurnIndex(state: GameState): number {
  const totalPlayers = state.players.length;
  let nextIndex = state.currentTurnIndex;

  for (let step = 0; step < totalPlayers; step += 1) {
    nextIndex = (nextIndex + 1) % totalPlayers;
    const player = state.players[nextIndex];

    if (player && !player.bankrupt) {
      return nextIndex;
    }
  }

  return state.currentTurnIndex;
}

export function setPlayerPosition(
  state: GameState,
  playerId: string,
  position: number,
): GameState {
  return updatePlayer(state, playerId, { position });
}
