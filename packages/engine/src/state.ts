import type { GameState, PlayerState } from "@repo/types";
import { STARTING_CASH } from "@repo/shared";

const MIN_PLAYERS = 2;
const MAX_PLAYERS = 6;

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
  }));

  return {
    players,
    ownership: {},
    currentTurnIndex: 0,
    phase: "roll",
    lastDiceRoll: null,
    pendingSpaceId: null,
    turnNumber: 1,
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
    lastDiceRoll: state.lastDiceRoll ? [...state.lastDiceRoll] : null,
  };
}

export function updatePlayer(
  state: GameState,
  playerId: string,
  update: Partial<PlayerState>,
): GameState {
  const next = cloneState(state);
  const index = next.players.findIndex((player) => player.playerId === playerId);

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
