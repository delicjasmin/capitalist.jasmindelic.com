import type { FinishReason, GameState } from "@repo/types";
import { releaseBankruptPlayerAssets } from "./bankruptcy";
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
