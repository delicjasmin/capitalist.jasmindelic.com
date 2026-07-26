import { getSpace, TAX_BRIBE_CATCH_CHANCE, taxBribeAmount } from "@repo/shared";
import type { GameState } from "@repo/types";
import { applyPendingTaxJail, finalizeTurnPhase, tryChargeDebt } from "./debt";
import { emitGameEvent } from "./events";
import { cloneState } from "./state";

export function beginTaxDecision(
  state: GameState,
  playerId: string,
): GameState {
  const player = state.players.find((entry) => entry.playerId === playerId);

  if (!player) {
    throw new Error(`Player not found: ${playerId}`);
  }

  const space = getSpace(player.position);
  const taxAmount = space.taxAmount ?? 0;

  if (space.kind !== "tax" || taxAmount <= 0) {
    const next = cloneState(state);
    next.phase = "turn_end";
    return finalizeTurnPhase(next);
  }

  const next = cloneState(state);
  next.pendingSpaceId = space.id;
  next.taxBribe = {
    playerId,
    spaceId: space.id,
    taxAmount,
    caught: null,
  };
  next.phase = "tax_decision";
  return next;
}

export function payTax(state: GameState, actorId: string): GameState {
  const taxBribe = state.taxBribe;

  if (
    state.phase !== "tax_decision" ||
    !taxBribe ||
    taxBribe.playerId !== actorId ||
    taxBribe.caught !== null
  ) {
    throw new Error("No tax decision in progress");
  }

  let next = cloneState(state);
  next.taxBribe = null;
  next.pendingTaxJail = null;
  next = tryChargeDebt(next, actorId, taxBribe.taxAmount, "tax", null);

  if (next.phase === "debt_decision") {
    return next;
  }

  next.phase = "turn_end";
  return finalizeTurnPhase(next);
}

export function attemptTaxBribe(state: GameState, actorId: string): GameState {
  const taxBribe = state.taxBribe;

  if (
    state.phase !== "tax_decision" ||
    !taxBribe ||
    taxBribe.playerId !== actorId ||
    taxBribe.caught !== null
  ) {
    throw new Error("No tax decision in progress");
  }

  const caught = Math.random() < TAX_BRIBE_CATCH_CHANCE;
  const amount = caught
    ? taxBribe.taxAmount
    : taxBribeAmount(taxBribe.taxAmount);

  let next = cloneState(state);
  next.taxBribe = { ...taxBribe, caught };
  next.pendingTaxJail = caught ? actorId : null;
  next = emitGameEvent(next, "tax_bribe", {
    playerId: actorId,
    amount,
    caught,
  });
  next = tryChargeDebt(next, actorId, amount, "tax", null);

  if (next.phase === "debt_decision") {
    return next;
  }

  return applyPendingTaxJail(next);
}
