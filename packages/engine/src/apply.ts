import { getSpace, isPurchasable } from "@repo/shared";
import type { ActionResult, GameAction, GameState } from "@repo/types";
import {
  cloneState,
  getCurrentPlayer,
  getNextTurnIndex,
} from "./state";
import { isGameFinished, resolveGameEnd } from "./game-end";
import * as movement from "./movement";
import { chargePlayer } from "./rent";
import { canBuyPendingSpace, resolveLanding } from "./resolve";

function failure(reason: string): ActionResult {
  return { ok: false, reason };
}

function success(state: GameState): ActionResult {
  return { ok: true, state: resolveGameEnd(state) };
}

function assertCurrentActor(state: GameState, actorId: string): ActionResult | null {
  const current = getCurrentPlayer(state);

  if (current.playerId !== actorId) {
    return failure("Not your turn");
  }

  if (current.bankrupt) {
    return failure("Bankrupt players cannot act");
  }

  return null;
}

function handleRollDice(state: GameState, actorId: string): ActionResult {
  if (state.phase !== "roll") {
    return failure("Dice can only be rolled at the start of a turn");
  }

  const dice = movement.rollDice();
  const steps = dice[0] + dice[1];

  let next = movement.setLastDiceRoll(state, dice);
  next = movement.movePlayer(next, actorId, steps);
  next = resolveLanding(next, actorId);

  return success(next);
}

function handleBuyProperty(state: GameState, actorId: string): ActionResult {
  if (state.phase !== "buy_decision" || !state.pendingSpaceId) {
    return failure("No property purchase is available");
  }

  if (!canBuyPendingSpace(state, actorId)) {
    return failure("Cannot buy this property");
  }

  const space = getSpace(
    state.players.find((player) => player.playerId === actorId)?.position ?? -1,
  );

  if (!isPurchasable(space) || space.price === null) {
    return failure("This space cannot be purchased");
  }

  let next = chargePlayer(state, actorId, space.price);
  next = cloneState(next);
  next.ownership[space.id] = actorId;
  next.phase = "turn_end";
  next.pendingSpaceId = null;

  return success(next);
}

function handlePassProperty(state: GameState, actorId: string): ActionResult {
  if (state.phase !== "buy_decision") {
    return failure("No property purchase is available");
  }

  const actorError = assertCurrentActor(state, actorId);
  if (actorError) {
    return actorError;
  }

  const next = cloneState(state);
  next.phase = "turn_end";
  next.pendingSpaceId = null;

  return success(next);
}

function handleEndTurn(state: GameState, actorId: string): ActionResult {
  if (state.phase !== "turn_end") {
    return failure("Turn cannot end yet");
  }

  const actorError = assertCurrentActor(state, actorId);
  if (actorError) {
    return actorError;
  }

  const next = cloneState(state);
  next.currentTurnIndex = getNextTurnIndex(state);
  next.phase = "roll";
  next.lastDiceRoll = null;
  next.pendingSpaceId = null;
  next.turnNumber += 1;

  const resolved = resolveGameEnd(next);
  if (isGameFinished(resolved)) {
    return success(resolved);
  }

  return success(next);
}

export function applyAction(
  state: GameState,
  action: GameAction,
  actorId: string,
): ActionResult {
  if (isGameFinished(state)) {
    return failure("Game is over");
  }

  if (action.type !== "end_turn" && action.type !== "pass_property") {
    const actorError = assertCurrentActor(state, actorId);
    if (actorError) {
      return actorError;
    }
  }

  switch (action.type) {
    case "roll_dice":
      return handleRollDice(state, actorId);
    case "buy_property":
      return handleBuyProperty(state, actorId);
    case "pass_property":
      return handlePassProperty(state, actorId);
    case "end_turn":
      return handleEndTurn(state, actorId);
    default:
      return failure("Unknown action");
  }
}

export { getCurrentPlayer, createInitialState } from "./state";
