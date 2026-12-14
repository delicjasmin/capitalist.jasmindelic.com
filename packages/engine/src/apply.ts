import { getDeedById, getSpace, isPurchasable, JAIL_FINE } from "@repo/shared";
import {
  type ActionResult,
  type CardDeck,
  type GameAction,
  type GameState,
  type RaceColor,
} from "@repo/types";
import {
  auctionBid,
  auctionPass,
  isAuctionActor,
  startAuction,
} from "./auction";
import { acknowledgeCard, returnAuditCardToDeck } from "./cards";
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
import {
  advanceToNextTurn,
  finalizeTurnPhase,
  getDebtActor,
  maybeBankruptAfterDebtAssetChange,
  payPendingDebt,
  tryChargeDebt,
} from "./debt";
import { assertDebugSpaceIndex, isDebugActionsEnabled } from "./debug";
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
import { canBuyPendingSpace, resolveLanding } from "./resolve";
import {
  acknowledgeSalaryNegotiation,
  rollSalaryNegotiation,
  selectSalaryOffer,
} from "./salary";
import { attemptTaxBribe, payTax } from "./tax";
import { borrowLoan, canBorrowLoan, canRepayLoan, repayLoan } from "./loan";
import {
  acceptTrade,
  cancelTrade,
  counterOffer,
  draftTrade,
  proposeTrade,
  rejectTrade,
} from "./trade";
import { cloneState, getCurrentPlayer, setPlayerPosition } from "./state";
import {
  finishGoRace,
  maybeAutoStartRace,
  passRaceBet,
  placeRaceBet,
} from "./go-race";

function failure(reason: string): ActionResult {
  return { ok: false, reason };
}

function success(state: GameState): ActionResult {
  return { ok: true, state: resolveGameEnd(state) };
}

function assertCurrentActor(
  state: GameState,
  actorId: string,
): ActionResult | null {
  const current = getCurrentPlayer(state);

  if (current.playerId !== actorId) {
    return failure("Not your turn");
  }

  if (current.bankrupt) {
    return failure("Bankrupt players cannot act");
  }

  return null;
}

function assertDebtOrTurnActor(
  state: GameState,
  actorId: string,
): ActionResult | null {
  if (state.phase === "debt_decision") {
    const debtActor = getDebtActor(state);

    if (debtActor !== actorId) {
      return failure("Not your debt to resolve");
    }

    const player = state.players.find((entry) => entry.playerId === actorId);

    if (!player || player.bankrupt) {
      return failure("Bankrupt players cannot act");
    }

    return null;
  }

  return assertCurrentActor(state, actorId);
}

function isAssetManagementPhase(state: GameState, actorId: string): boolean {
  if (state.phase === "debt_decision") {
    return getDebtActor(state) === actorId;
  }

  return state.phase === "turn_end" || state.phase === "roll";
}

function handleRollDice(
  state: GameState,
  actorId: string,
  forcedDice?: [number, number],
): ActionResult {
  const inJail = isInJail(state, actorId);

  if (inJail) {
    if (state.phase !== "jail_decision" && state.phase !== "roll") {
      return failure("You must resolve jail first");
    }

    if (mustPayJailFine(state, actorId)) {
      return failure("Pay the $50 fine or use an Audit release card");
    }
  } else if (state.phase !== "roll") {
    return failure("Dice can only be rolled at the start of a turn");
  }

  const dice = forcedDice ?? movement.rollDice();
  const isDoubles = dice[0] === dice[1];
  let next = movement.setLastDiceRoll(state, dice);

  if (inJail) {
    if (isDoubles) {
      next = releaseFromJail(next, actorId);
      next = movement.movePlayer(next, actorId, dice[0] + dice[1]);
      next = resolveLanding(next, actorId, { salaryNegotiation: true });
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
  next = resolveLanding(next, actorId, { salaryNegotiation: true });
  return success(next);
}

function handlePayJailFine(state: GameState, actorId: string): ActionResult {
  if (
    (state.phase !== "jail_decision" && state.phase !== "roll") ||
    !isInJail(state, actorId)
  ) {
    return failure("You are not in jail");
  }

  let next = tryChargeDebt(state, actorId, JAIL_FINE, "jail", null, "roll");

  if (next.phase === "debt_decision") {
    return success(next);
  }

  next = releaseFromJail(next, actorId);
  next = cloneState(next);
  next.phase = "roll";
  return success(next);
}

function handleUseAuditCard(
  state: GameState,
  actorId: string,
  deck: CardDeck,
): ActionResult {
  if (
    (state.phase !== "jail_decision" && state.phase !== "roll") ||
    !isInJail(state, actorId)
  ) {
    return failure("You are not in jail");
  }

  try {
    let next = returnAuditCardToDeck(state, actorId, deck);
    next = releaseFromJail(next, actorId);
    next.phase = "roll";
    return success(next);
  } catch (error) {
    return failure(
      error instanceof Error ? error.message : "Audit card failed",
    );
  }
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

  if (!isPurchasable(space)) {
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

function handlePayDebt(state: GameState, actorId: string): ActionResult {
  if (state.phase !== "debt_decision" || state.pendingDebtQueue.length === 0) {
    return failure("No debt payment due");
  }

  const debtActor = getDebtActor(state);

  if (debtActor !== actorId) {
    return failure("Not your debt to pay");
  }

  try {
    return success(payPendingDebt(state, actorId));
  } catch (error) {
    return failure(
      error instanceof Error ? error.message : "Debt payment failed",
    );
  }
}

function handleAcknowledgeCard(
  state: GameState,
  actorId: string,
): ActionResult {
  if (state.phase !== "card_decision" || !state.pendingCard) {
    return failure("No card to acknowledge");
  }

  const cardActorId =
    state.pendingCard.playerId ??
    state.players[state.currentTurnIndex]?.playerId;

  if (!cardActorId || cardActorId !== actorId) {
    return failure("Not your card to resolve");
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

  const current = getCurrentPlayer(state);

  // Allow a bankrupt current player to end turn so stuck multiplayer
  // games (from before auto-advance on bankruptcy) can recover.
  if (current.playerId !== actorId) {
    return failure("Not your turn");
  }

  const next = advanceToNextTurn(state);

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

  const space = getDeedById(spaceId);
  if (!space || !canBuildHouse(state, actorId, space)) {
    return failure("Cannot build on this property");
  }

  try {
    return success(buildHouse(state, actorId, space));
  } catch (error) {
    return failure(error instanceof Error ? error.message : "Build failed");
  }
}

function handleSellHouse(
  state: GameState,
  actorId: string,
  spaceId: string,
): ActionResult {
  if (!isAssetManagementPhase(state, actorId)) {
    return failure("Sell only when allowed to manage assets");
  }

  const actorError = assertDebtOrTurnActor(state, actorId);
  if (actorError) {
    return actorError;
  }

  const space = getDeedById(spaceId);
  if (!space || !canSellHouse(state, actorId, space)) {
    return failure("Cannot sell building on this property");
  }

  try {
    return success(
      maybeBankruptAfterDebtAssetChange(
        sellHouse(state, actorId, space),
        actorId,
      ),
    );
  } catch (error) {
    return failure(error instanceof Error ? error.message : "Sell failed");
  }
}

function handleMortgage(
  state: GameState,
  actorId: string,
  spaceId: string,
): ActionResult {
  if (!isAssetManagementPhase(state, actorId)) {
    return failure("Mortgage only when allowed to manage assets");
  }

  const actorError = assertDebtOrTurnActor(state, actorId);
  if (actorError) {
    return actorError;
  }

  const space = getDeedById(spaceId);
  if (!space || !canMortgage(state, actorId, space)) {
    return failure("Cannot mortgage this property");
  }

  try {
    return success(
      maybeBankruptAfterDebtAssetChange(
        mortgageProperty(state, actorId, space),
        actorId,
      ),
    );
  } catch (error) {
    return failure(error instanceof Error ? error.message : "Mortgage failed");
  }
}

function handleUnmortgage(
  state: GameState,
  actorId: string,
  spaceId: string,
): ActionResult {
  const actorError = assertDebtOrTurnActor(state, actorId);
  if (actorError) {
    return actorError;
  }

  const space = getDeedById(spaceId);
  if (!space || !canUnmortgage(state, actorId, space)) {
    return failure("Cannot unmortgage this property");
  }

  try {
    return success(unmortgageProperty(state, actorId, space));
  } catch (error) {
    return failure(
      error instanceof Error ? error.message : "Unmortgage failed",
    );
  }
}

function assertActivePlayer(
  state: GameState,
  actorId: string,
): ActionResult | null {
  const player = state.players.find((entry) => entry.playerId === actorId);

  if (!player || player.bankrupt) {
    return failure("Bankrupt players cannot act");
  }

  return null;
}

function handlePlaceRaceBet(
  state: GameState,
  actorId: string,
  color: RaceColor,
  amount: number,
): ActionResult {
  if (state.phase !== "go_race_betting") {
    return failure("GO race betting is not active");
  }

  const actorError = assertActivePlayer(state, actorId);
  if (actorError) {
    return actorError;
  }

  try {
    return success(placeRaceBet(state, actorId, color, amount));
  } catch (error) {
    return failure(error instanceof Error ? error.message : "Bet failed");
  }
}

function handlePassRaceBet(state: GameState, actorId: string): ActionResult {
  if (state.phase !== "go_race_betting") {
    return failure("GO race betting is not active");
  }

  const actorError = assertActivePlayer(state, actorId);
  if (actorError) {
    return actorError;
  }

  try {
    return success(passRaceBet(state, actorId));
  } catch (error) {
    return failure(error instanceof Error ? error.message : "Pass failed");
  }
}

function handleAdvanceGoRace(state: GameState, actorId: string): ActionResult {
  if (state.phase === "go_race") {
    return success(state);
  }

  if (state.phase !== "go_race_betting") {
    if (!state.goRace) {
      return success(state);
    }

    return failure("GO race betting is not active");
  }

  const actorError = assertActivePlayer(state, actorId);
  if (actorError) {
    return actorError;
  }

  return success(maybeAutoStartRace(state));
}

function handleFinishGoRace(state: GameState, actorId: string): ActionResult {
  if (state.phase !== "go_race") {
    if (!state.goRace) {
      return success(state);
    }

    return failure("GO race is not running");
  }

  const actorError = assertActivePlayer(state, actorId);
  if (actorError) {
    return actorError;
  }

  try {
    return success(finishGoRace(state));
  } catch (error) {
    return failure(
      error instanceof Error ? error.message : "Race finish failed",
    );
  }
}

function handleDebugLandOn(
  state: GameState,
  actorId: string,
  spaceIndex: number,
): ActionResult {
  if (!isDebugActionsEnabled()) {
    return failure("Debug actions are disabled");
  }

  if (state.phase !== "roll" && state.phase !== "turn_end") {
    return failure("Debug landing is only allowed during your turn");
  }

  const actorError = assertCurrentActor(state, actorId);
  if (actorError) {
    return actorError;
  }

  try {
    assertDebugSpaceIndex(spaceIndex);
  } catch (error) {
    return failure(error instanceof Error ? error.message : "Invalid space");
  }

  let next = setPlayerPosition(state, actorId, spaceIndex);
  next = cloneState(next);
  next.consecutiveDoubles = 0;
  next.lastDiceRoll = null;
  next = resolveLanding(next, actorId, { salaryNegotiation: true });

  return success(next);
}

function handleDebugRollDice(
  state: GameState,
  actorId: string,
  die1: number,
  die2: number,
): ActionResult {
  if (!isDebugActionsEnabled()) {
    return failure("Debug actions are disabled");
  }

  if (
    !Number.isInteger(die1) ||
    !Number.isInteger(die2) ||
    die1 < 1 ||
    die1 > 6 ||
    die2 < 1 ||
    die2 > 6
  ) {
    return failure("Dice must be integers from 1 to 6");
  }

  return handleRollDice(state, actorId, [die1, die2]);
}

function handleBorrowLoan(
  state: GameState,
  actorId: string,
  amount: number,
): ActionResult {
  if (state.phase === "debt_decision") {
    const actorError = assertDebtOrTurnActor(state, actorId);
    if (actorError) {
      return actorError;
    }

    if (!canBorrowLoan(state, actorId, amount)) {
      return failure("Cannot borrow that amount");
    }

    try {
      return success(
        maybeBankruptAfterDebtAssetChange(
          borrowLoan(state, actorId, amount),
          actorId,
        ),
      );
    } catch (error) {
      return failure(error instanceof Error ? error.message : "Borrow failed");
    }
  }

  if (state.phase !== "turn_end" && state.phase !== "roll") {
    return failure("Borrow only during your turn");
  }

  const actorError = assertCurrentActor(state, actorId);
  if (actorError) {
    return actorError;
  }

  if (!canBorrowLoan(state, actorId, amount)) {
    return failure("Cannot borrow that amount");
  }

  try {
    return success(borrowLoan(state, actorId, amount));
  } catch (error) {
    return failure(error instanceof Error ? error.message : "Borrow failed");
  }
}

function handleRepayLoan(
  state: GameState,
  actorId: string,
  amount: number,
): ActionResult {
  if (state.phase !== "turn_end" && state.phase !== "roll") {
    return failure("Repay only during your turn");
  }

  const actorError = assertCurrentActor(state, actorId);
  if (actorError) {
    return actorError;
  }

  if (!canRepayLoan(state, actorId, amount)) {
    return failure("Cannot repay that amount");
  }

  try {
    return success(repayLoan(state, actorId, amount));
  } catch (error) {
    return failure(error instanceof Error ? error.message : "Repay failed");
  }
}

function handlePayTax(state: GameState, actorId: string): ActionResult {
  try {
    return success(payTax(state, actorId));
  } catch (error) {
    return failure(error instanceof Error ? error.message : "Tax failed");
  }
}

function handleAttemptTaxBribe(
  state: GameState,
  actorId: string,
): ActionResult {
  try {
    return success(attemptTaxBribe(state, actorId));
  } catch (error) {
    return failure(error instanceof Error ? error.message : "Bribe failed");
  }
}

function handleSelectSalaryOffer(
  state: GameState,
  actorId: string,
  raisePercent: number,
): ActionResult {
  try {
    return success(selectSalaryOffer(state, actorId, raisePercent));
  } catch (error) {
    return failure(
      error instanceof Error ? error.message : "Could not select offer",
    );
  }
}

function handleRollSalaryNegotiation(
  state: GameState,
  actorId: string,
): ActionResult {
  try {
    const dice = movement.rollDice();
    return success(rollSalaryNegotiation(state, actorId, dice));
  } catch (error) {
    return failure(
      error instanceof Error ? error.message : "Negotiation roll failed",
    );
  }
}

function handleAcknowledgeSalaryNegotiation(
  state: GameState,
  actorId: string,
): ActionResult {
  try {
    return success(acknowledgeSalaryNegotiation(state, actorId));
  } catch (error) {
    return failure(
      error instanceof Error ? error.message : "Could not continue",
    );
  }
}

export function applyAction(
  state: GameState,
  action: GameAction,
  actorId: string,
): ActionResult {
  const result = applyActionBody(state, action, actorId);
  if (!result.ok) {
    return result;
  }

  return {
    ok: true,
    state: { ...result.state, lastActionType: action.type },
  };
}

function applyActionBody(
  state: GameState,
  action: GameAction,
  actorId: string,
): ActionResult {
  if (isGameFinished(state)) {
    return failure("Game is over");
  }

  const skipTurnCheck = new Set([
    "draft_trade",
    "accept_trade",
    "reject_trade",
    "counter_offer",
    "cancel_trade",
    "propose_trade",
    "end_turn",
    "pass_property",
    "auction_bid",
    "auction_pass",
    "acknowledge_card",
    "pay_debt",
    "place_race_bet",
    "pass_race_bet",
    "advance_go_race",
    "finish_go_race",
    "debug_land_on",
    "debug_roll_dice",
    "sell_house",
    "mortgage_property",
    "unmortgage_property",
    "borrow_loan",
  ]);

  const assetActions = new Set([
    "sell_house",
    "mortgage_property",
    "unmortgage_property",
  ]);

  if (!skipTurnCheck.has(action.type)) {
    const actorError = assertCurrentActor(state, actorId);
    if (actorError) {
      return actorError;
    }
  }

  if (assetActions.has(action.type)) {
    const actorError = assertDebtOrTurnActor(state, actorId);
    if (actorError) {
      return actorError;
    }
  }

  switch (action.type) {
    case "roll_dice":
      return handleRollDice(state, actorId);
    case "pay_jail_fine":
      return handlePayJailFine(state, actorId);
    case "use_audit_card":
      return handleUseAuditCard(state, actorId, action.deck);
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
    case "pay_debt":
      return handlePayDebt(state, actorId);
    case "pay_tax":
      return handlePayTax(state, actorId);
    case "attempt_tax_bribe":
      return handleAttemptTaxBribe(state, actorId);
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
    case "borrow_loan":
      return handleBorrowLoan(state, actorId, action.amount);
    case "repay_loan":
      return handleRepayLoan(state, actorId, action.amount);
    case "propose_trade":
      try {
        return success(
          proposeTrade(state, actorId, {
            toPlayerId: action.toPlayerId,
            fromCash: action.offerCash,
            toCash: action.requestCash,
            fromProperties: action.offerProperties,
            toProperties: action.requestProperties,
            fromAuditRelease: action.offerAuditRelease,
            toAuditRelease: action.requestAuditRelease,
          }),
        );
      } catch (error) {
        return failure(error instanceof Error ? error.message : "Trade failed");
      }
    case "draft_trade":
      try {
        return success(draftTrade(state, actorId, action.toPlayerId));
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
    case "counter_offer":
      try {
        return success(counterOffer(state, actorId));
      } catch (error) {
        return failure(error instanceof Error ? error.message : "Trade failed");
      }
    case "cancel_trade":
      try {
        return success(cancelTrade(state, actorId));
      } catch (error) {
        return failure(error instanceof Error ? error.message : "Trade failed");
      }
    case "place_race_bet":
      return handlePlaceRaceBet(state, actorId, action.color, action.amount);
    case "pass_race_bet":
      return handlePassRaceBet(state, actorId);
    case "advance_go_race":
      return handleAdvanceGoRace(state, actorId);
    case "finish_go_race":
      return handleFinishGoRace(state, actorId);
    case "select_salary_offer":
      return handleSelectSalaryOffer(state, actorId, action.raisePercent);
    case "roll_salary_negotiation":
      return handleRollSalaryNegotiation(state, actorId);
    case "acknowledge_salary_negotiation":
      return handleAcknowledgeSalaryNegotiation(state, actorId);
    case "debug_land_on":
      return handleDebugLandOn(state, actorId, action.spaceIndex);
    case "debug_roll_dice":
      return handleDebugRollDice(state, actorId, action.die1, action.die2);
    default: {
      const _exhaustive: never = action;
      return failure(`Unknown action: ${(_exhaustive as GameAction).type}`);
    }
  }
}
