import {
  availableSalaryOffers,
  getSalaryOffer,
  MAX_SALARY_RAISE_PERCENT,
  negotiationSucceeded,
  paydaySalary,
} from "@repo/shared";
import type { GameState, SalaryNegotiationState } from "@repo/types";
import { finalizeTurnPhase } from "./debt";
import { isInJail } from "./jail";
import { cloneState, updatePlayer } from "./state";

export { paydaySalary };

export function getPlayerPaydaySalary(
  state: GameState,
  playerId: string,
): number {
  const player = state.players.find((entry) => entry.playerId === playerId);
  return paydaySalary(player?.salaryRaisePercent ?? 0);
}

export function beginSalaryNegotiation(
  state: GameState,
  playerId: string,
): GameState {
  if (isInJail(state, playerId)) {
    const next = cloneState(state);
    next.phase = "turn_end";
    return finalizeTurnPhase(next);
  }

  const player = state.players.find((entry) => entry.playerId === playerId);
  if (!player || player.bankrupt) {
    const next = cloneState(state);
    next.phase = "turn_end";
    return finalizeTurnPhase(next);
  }

  const offers = availableSalaryOffers(player.salaryRaisePercent ?? 0);
  if (offers.length === 0) {
    const next = cloneState(state);
    next.phase = "turn_end";
    return finalizeTurnPhase(next);
  }

  const next = cloneState(state);
  next.salaryNegotiation = {
    playerId,
    selectedRaisePercent: null,
    dice: null,
    success: null,
  };
  next.phase = "salary_negotiation";
  return next;
}

export function selectSalaryOffer(
  state: GameState,
  actorId: string,
  raisePercent: number,
): GameState {
  const negotiation = state.salaryNegotiation;
  if (
    state.phase !== "salary_negotiation" ||
    !negotiation ||
    negotiation.playerId !== actorId
  ) {
    throw new Error("No salary negotiation in progress");
  }

  if (negotiation.dice !== null) {
    throw new Error("Offer already locked in");
  }

  const player = state.players.find((entry) => entry.playerId === actorId);
  const offers = availableSalaryOffers(player?.salaryRaisePercent ?? 0);
  if (!offers.some((offer) => offer.raisePercent === raisePercent)) {
    throw new Error("That offer is not available");
  }

  const next = cloneState(state);
  next.salaryNegotiation = {
    ...negotiation,
    selectedRaisePercent: raisePercent,
    dice: null,
    success: null,
  };
  return next;
}

export function rollSalaryNegotiation(
  state: GameState,
  actorId: string,
  dice: [number, number],
): GameState {
  const negotiation = state.salaryNegotiation;
  if (
    state.phase !== "salary_negotiation" ||
    !negotiation ||
    negotiation.playerId !== actorId
  ) {
    throw new Error("No salary negotiation in progress");
  }

  if (negotiation.selectedRaisePercent === null) {
    throw new Error("Select an offer first");
  }

  if (negotiation.dice !== null) {
    throw new Error("Already rolled");
  }

  const offer = getSalaryOffer(negotiation.selectedRaisePercent);
  if (!offer) {
    throw new Error("Unknown offer");
  }

  const player = state.players.find((entry) => entry.playerId === actorId);
  if (!player) {
    throw new Error("Player not found");
  }

  const available = availableSalaryOffers(player.salaryRaisePercent ?? 0);
  if (!available.some((entry) => entry.raisePercent === offer.raisePercent)) {
    throw new Error("That offer no longer fits under the salary cap");
  }

  const success = negotiationSucceeded(dice, offer.minDiceTotal);

  let next = cloneState(state);
  const updatedNegotiation: SalaryNegotiationState = {
    playerId: actorId,
    selectedRaisePercent: offer.raisePercent,
    dice,
    success,
  };
  next.salaryNegotiation = updatedNegotiation;

  if (success) {
    next = updatePlayer(next, actorId, {
      salaryRaisePercent: Math.min(
        MAX_SALARY_RAISE_PERCENT,
        (player.salaryRaisePercent ?? 0) + offer.raisePercent,
      ),
    });
  }

  return next;
}

export function acknowledgeSalaryNegotiation(
  state: GameState,
  actorId: string,
): GameState {
  const negotiation = state.salaryNegotiation;
  if (
    state.phase !== "salary_negotiation" ||
    !negotiation ||
    negotiation.playerId !== actorId
  ) {
    throw new Error("No salary negotiation in progress");
  }

  if (negotiation.success === null) {
    throw new Error("Roll before continuing");
  }

  const next = cloneState(state);
  next.salaryNegotiation = null;
  next.phase = "turn_end";
  return finalizeTurnPhase(next);
}
