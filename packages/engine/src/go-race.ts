import {
  GO_RACE_BETTING_MS,
  GO_RACE_DURATION_MS,
  RACE_COLORS,
} from "@repo/shared";
import type { GameState, RaceColor } from "@repo/types";
import { getActivePlayers } from "./game-end";
import { emitGameEvent } from "./events";
import { cloneState, updatePlayer } from "./state";
import { finalizeTurnPhase } from "./debt";

function hashSeed(seed: string): number {
  let hash = 2166136261;

  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }

  return hash >>> 0;
}

export function pickRaceWinner(state: GameState): RaceColor {
  const goRace = state.goRace;

  if (!goRace) {
    throw new Error("GO race state is missing");
  }

  const seed = `${state.turnNumber}|${goRace.landingPlayerId}|${goRace.bettingDeadlineMs}`;
  const index = hashSeed(seed) % RACE_COLORS.length;
  return RACE_COLORS[index] ?? "red";
}

export function getEligibleRacePlayerIds(state: GameState): string[] {
  return getActivePlayers(state).map((player) => player.playerId);
}

function assertGoRaceBetting(state: GameState): void {
  if (state.phase !== "go_race_betting" || !state.goRace) {
    throw new Error("GO race betting is not active");
  }

  if (state.goRace.stage !== "betting") {
    throw new Error("GO race betting has ended");
  }
}

function assertGoRaceRunning(state: GameState): void {
  if (state.phase !== "go_race" || !state.goRace) {
    throw new Error("GO race is not running");
  }

  if (state.goRace.stage !== "racing") {
    throw new Error("GO race is not in progress");
  }
}

export function beginGoRace(
  state: GameState,
  landingPlayerId: string,
  nowMs = Date.now(),
): GameState {
  const next = cloneState(state);
  next.goRace = {
    landingPlayerId,
    stage: "betting",
    bets: {},
    winnerColor: null,
    bettingDeadlineMs: nowMs + GO_RACE_BETTING_MS,
    raceStartedAtMs: null,
  };
  next.phase = "go_race_betting";
  return next;
}

export function placeRaceBet(
  state: GameState,
  actorId: string,
  color: RaceColor,
  amount: number,
  nowMs = Date.now(),
): GameState {
  assertGoRaceBetting(state);

  const player = state.players.find((entry) => entry.playerId === actorId);

  if (!player || player.bankrupt) {
    throw new Error("Only active players can bet on the GO race");
  }

  if (!RACE_COLORS.includes(color)) {
    throw new Error("Invalid race color");
  }

  if (state.goRace!.bets[actorId] !== undefined) {
    throw new Error("You already placed a bet or passed");
  }

  if (!Number.isInteger(amount) || amount < 1 || amount > player.cash) {
    throw new Error("Bet must be between $1 and your cash");
  }

  let next = updatePlayer(state, actorId, { cash: player.cash - amount });
  next = cloneState(next);
  next.goRace = {
    ...next.goRace!,
    bets: {
      ...next.goRace!.bets,
      [actorId]: { color, amount },
    },
  };

  return maybeAutoStartRace(next, nowMs);
}

export function passRaceBet(
  state: GameState,
  actorId: string,
  nowMs = Date.now(),
): GameState {
  assertGoRaceBetting(state);

  const player = state.players.find((entry) => entry.playerId === actorId);

  if (!player || player.bankrupt) {
    throw new Error("Only active players can pass on the GO race");
  }

  if (state.goRace!.bets[actorId] !== undefined) {
    throw new Error("You already placed a bet or passed");
  }

  let next = cloneState(state);
  next.goRace = {
    ...next.goRace!,
    bets: {
      ...next.goRace!.bets,
      [actorId]: "passed",
    },
  };

  return maybeAutoStartRace(next, nowMs);
}

export function maybeAutoStartRace(
  state: GameState,
  nowMs = Date.now(),
): GameState {
  if (state.phase !== "go_race_betting" || !state.goRace) {
    return state;
  }

  const eligibleIds = getEligibleRacePlayerIds(state);
  const allResponded = eligibleIds.every(
    (playerId) => state.goRace!.bets[playerId] !== undefined,
  );
  const pastDeadline = nowMs >= state.goRace.bettingDeadlineMs;

  if (!allResponded && !pastDeadline) {
    return state;
  }

  const winnerColor = pickRaceWinner(state);
  let next = cloneState(state);
  next.goRace = {
    ...next.goRace!,
    stage: "racing",
    winnerColor,
    raceStartedAtMs: nowMs,
  };
  next.phase = "go_race";
  next = emitGameEvent(next, "go_race_started", { winnerColor });

  return next;
}

export function finishGoRace(state: GameState, nowMs = Date.now()): GameState {
  assertGoRaceRunning(state);

  const raceStartedAtMs = state.goRace!.raceStartedAtMs;

  if (raceStartedAtMs === null) {
    throw new Error("Race has not started");
  }

  if (nowMs < raceStartedAtMs + GO_RACE_DURATION_MS) {
    return state;
  }

  const winnerColor = state.goRace!.winnerColor;

  if (!winnerColor) {
    throw new Error("Race winner is missing");
  }

  let next = cloneState(state);
  const bets = next.goRace!.bets;

  for (const [playerId, bet] of Object.entries(bets)) {
    if (bet === "passed" || bet.color !== winnerColor) {
      continue;
    }

    const player = next.players.find((entry) => entry.playerId === playerId);

    if (player) {
      next = updatePlayer(next, playerId, {
        cash: player.cash + bet.amount * 2,
      });
    }
  }

  next = emitGameEvent(next, "go_race_finished", {
    winnerColor,
    raceBets: { ...bets },
  });
  next.goRace = null;
  next.phase = "turn_end";
  next = finalizeTurnPhase(next);

  return next;
}

export function resolveStaleGoRace(
  state: GameState,
  nowMs = Date.now(),
): GameState {
  if (state.phase === "go_race_betting" && state.goRace?.stage === "betting") {
    const started = maybeAutoStartRace(state, nowMs);

    if (
      started.phase !== state.phase ||
      started.goRace?.stage !== state.goRace?.stage
    ) {
      return started;
    }
  }

  if (state.phase === "go_race" && state.goRace?.stage === "racing") {
    const raceStartedAtMs = state.goRace.raceStartedAtMs;

    if (
      raceStartedAtMs !== null &&
      nowMs >= raceStartedAtMs + GO_RACE_DURATION_MS
    ) {
      return finishGoRace(state, nowMs);
    }
  }

  return state;
}
