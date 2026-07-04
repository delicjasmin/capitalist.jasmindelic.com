import { getSpace, isPurchasable, JAIL_FINE } from "@repo/shared";
import type { ActionResult, GameAction, GameState } from "@repo/types";
import {
  auctionBid,
  auctionPass,
  isAuctionActor,
  startAuction,
} from "./auction";
import { acknowledgeCard } from "./cards";
import {
  buildHouse,
  canBuildHouse,
  canMortgage,
  canSellHouse,
  canUnmortgage,
  mortgageProperty,
  sellHouse,
  unmortgageProperty,
} from "./buildings";
import { chargeToPot } from "./free-parking";
import { isGameFinished, resolveGameEnd } from "./game-end";
import {
  incrementJailTurns,
  isInJail,
  mustPayJailFine,
  releaseFromJail,
  sendToJail,
} from "./jail";
import * as movement from "./movement";
import { chargePlayer } from "./rent";
import {
  canBuyPendingSpace,
  finalizeTurnPhase,
  payPendingRent,
  resolveLanding,
} from "./resolve";
import {
  acceptTrade,
  cancelTrade,
  proposeTrade,
  rejectTrade,
} from "./trade";
import {
  cloneState,
  getCurrentPlayer,
  getNextTurnIndex,
} from "./state";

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

function isAssetManagementPhase(phase: GameState["phase"]): boolean {
  return phase === "turn_end" || phase === "roll" || phase === "rent_decision";
}

function beginNextTurnPhase(state: GameState): GameState {
  const next = cloneState(state);
  next.consecutiveDoubles = 0;
  const current = getCurrentPlayer(next);

  if (isInJail(next, current.playerId)) {
    next.phase = "jail_decision";
  } else {
    next.phase = "roll";
  }

  return next;
}

function handleRollDice(state: GameState, actorId: string): ActionResult {
  const inJail = isInJail(state, actorId);

  if (inJail) {
    if (state.phase !== "jail_decision") {
      return failure("You must resolve jail first");
    }

    if (mustPayJailFine(state, actorId)) {
      return failure("Pay the $50 fine or use a Get Out of Jail Free card");
    }
  } else if (state.phase !== "roll") {
    return failure("Dice can only be rolled at the start of a turn");
  }

  const dice = movement.rollDice();
  const isDoubles = dice[0] === dice[1];
  let next = movement.setLastDiceRoll(state, dice);

  if (inJail) {
    if (isDoubles) {
      next = releaseFromJail(next, actorId);
      next = movement.movePlayer(next, actorId, dice[0] + dice[1]);
      next = resolveLanding(next, actorId);
      return success(next);
    }

    next = incrementJailTurns(next, actorId);
    next = cloneState(next);
    next.phase = "turn_end";
    return success(next);
  }

  if (isDoubles) {
    next.consecutiveDoubles = state.consecutiveDoubles + 1;

    if (next.consecutiveDoubles >= 3) {
      next = sendToJail(next, actorId);
      next.consecutiveDoubles = 0;
      next.phase = "turn_end";
      return success(next);
    }
  } else {
    next.consecutiveDoubles = 0;
  }

  next = movement.movePlayer(next, actorId, dice[0] + dice[1]);
  next = resolveLanding(next, actorId);
  return success(next);
}

function handlePayJailFine(state: GameState, actorId: string): ActionResult {
  if (state.phase !== "jail_decision" || !isInJail(state, actorId)) {
    return failure("You are not in jail");
  }

  const player = state.players.find((entry) => entry.playerId === actorId);

  if (!player || player.cash < JAIL_FINE) {
    return failure("Insufficient cash for jail fine");
  }

  let next = chargeToPot(state, actorId, JAIL_FINE);
  next = releaseFromJail(next, actorId);
  next = cloneState(next);
  next.phase = "roll";
  return success(next);
}

function handleUseJailCard(
  state: GameState,
  actorId: string,
  deck: "chance" | "community",
): ActionResult {
  if (state.phase !== "jail_decision" || !isInJail(state, actorId)) {
    return failure("You are not in jail");
  }

  const cards = state.jailCards[actorId];

  if (!cards || cards[deck] < 1) {
    return failure("You do not have that jail card");
  }

  let next = cloneState(state);
  next.jailCards[actorId] = { ...cards, [deck]: cards[deck] - 1 };
  next = releaseFromJail(next, actorId);
  next.phase = "roll";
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
  next.pendingSpaceId = null;
  next.phase = "turn_end";
  next = finalizeTurnPhase(next);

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

  let next = cloneState(state);
  next.pendingSpaceId = null;
  next.phase = "turn_end";
  next = finalizeTurnPhase(next);

  return success(next);
}

function handleStartAuction(state: GameState, actorId: string): ActionResult {
  if (state.phase !== "buy_decision") {
    return failure("No property available to auction");
  }

  const actorError = assertCurrentActor(state, actorId);
  if (actorError) {
    return actorError;
  }

  try {
    return success(startAuction(state, actorId));
  } catch (error) {
    return failure(error instanceof Error ? error.message : "Auction failed");
  }
}

function handleAuctionBid(
  state: GameState,
  actorId: string,
  amount: number,
): ActionResult {
  if (!isAuctionActor(state, actorId)) {
    return failure("Not your turn to bid");
  }

  try {
    return success(auctionBid(state, actorId, amount));
  } catch (error) {
    return failure(error instanceof Error ? error.message : "Bid failed");
  }
}

function handleAuctionPass(state: GameState, actorId: string): ActionResult {
  if (!isAuctionActor(state, actorId)) {
    return failure("Not your turn to bid");
  }

  try {
    return success(auctionPass(state, actorId));
  } catch (error) {
    return failure(error instanceof Error ? error.message : "Pass failed");
  }
}

function handlePayRent(state: GameState, actorId: string): ActionResult {
  if (state.phase !== "rent_decision" || !state.pendingRent) {
    return failure("No rent payment due");
  }

  const actorError = assertCurrentActor(state, actorId);
  if (actorError) {
    return actorError;
  }

  try {
    return success(payPendingRent(state, actorId));
  } catch (error) {
    return failure(error instanceof Error ? error.message : "Rent payment failed");
  }
}

function handleAcknowledgeCard(state: GameState, actorId: string): ActionResult {
  if (state.phase !== "card_decision" || !state.pendingCard) {
    return failure("No card to acknowledge");
  }

  const actorError = assertCurrentActor(state, actorId);
  if (actorError) {
    return actorError;
  }

  let next = acknowledgeCard(state);

  if (next.phase === "turn_end") {
    next = finalizeTurnPhase(next);
  }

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

  let next = cloneState(state);
  next.currentTurnIndex = getNextTurnIndex(state);
  next.lastDiceRoll = null;
  next.pendingSpaceId = null;
  next.consecutiveDoubles = 0;
  next.turnNumber += 1;
  next = beginNextTurnPhase(next);

  const resolved = resolveGameEnd(next);
  if (isGameFinished(resolved)) {
    return success(resolved);
  }

  return success(next);
}

function handleBuildHouse(
  state: GameState,
  actorId: string,
  spaceId: string,
): ActionResult {
  if (state.phase !== "turn_end" && state.phase !== "roll") {
    return failure("Build only during your turn");
  }

  const actorError = assertCurrentActor(state, actorId);
  if (actorError) {
    return actorError;
  }

  if (!canBuildHouse(state, actorId, spaceId)) {
    return failure("Cannot build on this property");
  }

  try {
    return success(buildHouse(state, actorId, spaceId));
  } catch (error) {
    return failure(error instanceof Error ? error.message : "Build failed");
  }
}

function handleSellHouse(
  state: GameState,
  actorId: string,
  spaceId: string,
): ActionResult {
  if (!isAssetManagementPhase(state.phase)) {
    return failure("Sell only during your turn");
  }

  const actorError = assertCurrentActor(state, actorId);
  if (actorError) {
    return actorError;
  }

  if (!canSellHouse(state, actorId, spaceId)) {
    return failure("Cannot sell building on this property");
  }

  try {
    return success(sellHouse(state, actorId, spaceId));
  } catch (error) {
    return failure(error instanceof Error ? error.message : "Sell failed");
  }
}

function handleMortgage(
  state: GameState,
  actorId: string,
  spaceId: string,
): ActionResult {
  if (!isAssetManagementPhase(state.phase)) {
    return failure("Mortgage only during your turn");
  }

  const actorError = assertCurrentActor(state, actorId);
  if (actorError) {
    return actorError;
  }

  if (!canMortgage(state, actorId, spaceId)) {
    return failure("Cannot mortgage this property");
  }

  try {
    return success(mortgageProperty(state, actorId, spaceId));
  } catch (error) {
    return failure(error instanceof Error ? error.message : "Mortgage failed");
  }
}

function handleUnmortgage(
  state: GameState,
  actorId: string,
  spaceId: string,
): ActionResult {
  const actorError = assertCurrentActor(state, actorId);
  if (actorError) {
    return actorError;
  }

  if (!canUnmortgage(state, actorId, spaceId)) {
    return failure("Cannot unmortgage this property");
  }

  try {
    return success(unmortgageProperty(state, actorId, spaceId));
  } catch (error) {
    return failure(
      error instanceof Error ? error.message : "Unmortgage failed",
    );
  }
}

export function applyAction(
  state: GameState,
  action: GameAction,
  actorId: string,
): ActionResult {
  if (isGameFinished(state)) {
    return failure("Game is over");
  }

  const skipTurnCheck = new Set([
    "accept_trade",
    "reject_trade",
    "cancel_trade",
    "propose_trade",
    "end_turn",
    "pass_property",
    "auction_bid",
    "auction_pass",
    "acknowledge_card",
  ]);

  if (!skipTurnCheck.has(action.type)) {
    const actorError = assertCurrentActor(state, actorId);
    if (actorError) {
      return actorError;
    }
  }

  switch (action.type) {
    case "roll_dice":
      return handleRollDice(state, actorId);
    case "pay_jail_fine":
      return handlePayJailFine(state, actorId);
    case "use_jail_card":
      return handleUseJailCard(state, actorId, action.deck);
    case "buy_property":
      return handleBuyProperty(state, actorId);
    case "pass_property":
      return handlePassProperty(state, actorId);
    case "start_auction":
      return handleStartAuction(state, actorId);
    case "auction_bid":
      return handleAuctionBid(state, actorId, action.amount);
    case "auction_pass":
      return handleAuctionPass(state, actorId);
    case "pay_rent":
      return handlePayRent(state, actorId);
    case "acknowledge_card":
      return handleAcknowledgeCard(state, actorId);
    case "end_turn":
      return handleEndTurn(state, actorId);
    case "build_house":
      return handleBuildHouse(state, actorId, action.spaceId);
    case "sell_house":
      return handleSellHouse(state, actorId, action.spaceId);
    case "mortgage_property":
      return handleMortgage(state, actorId, action.spaceId);
    case "unmortgage_property":
      return handleUnmortgage(state, actorId, action.spaceId);
    case "propose_trade":
      try {
        return success(
          proposeTrade(state, actorId, {
            toPlayerId: action.toPlayerId,
            fromCash: action.offerCash,
            toCash: action.requestCash,
            fromProperties: action.offerProperties,
            toProperties: action.requestProperties,
          }),
        );
      } catch (error) {
        return failure(error instanceof Error ? error.message : "Trade failed");
      }
    case "accept_trade":
      try {
        return success(acceptTrade(state, actorId));
      } catch (error) {
        return failure(error instanceof Error ? error.message : "Trade failed");
      }
    case "reject_trade":
      try {
        return success(rejectTrade(state, actorId));
      } catch (error) {
        return failure(error instanceof Error ? error.message : "Trade failed");
      }
    case "cancel_trade":
      try {
        return success(cancelTrade(state, actorId));
      } catch (error) {
        return failure(error instanceof Error ? error.message : "Trade failed");
      }
    default:
      return failure("Unknown action");
  }
}

export { getCurrentPlayer, createInitialState } from "./state";
