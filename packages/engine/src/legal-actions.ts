import {
  auctionMinBid,
  availableSalaryOffers,
  BOARD_BY_ID,
  getDeedById,
} from "@repo/shared";
import type { GameAction, GameState } from "@repo/types";
import { isAuctionActor } from "./auction";
import {
  canBuildHouse,
  canMortgage,
  canSellHouse,
  canUnmortgage,
} from "./buildings";
import { canRaiseCashForDebt, getDebtActor } from "./debt";
import { isGameFinished } from "./game-end";
import { getEligibleRacePlayerIds } from "./go-race";
import { isInJail, mustPayJailFine } from "./jail";
import {
  canBorrowLoan,
  canRepayLoan,
  getLoanBalance,
  loanBorrowRoom,
} from "./loan";
import { getPlayerProperties } from "./properties";
import { canBuyPendingSpace } from "./resolve";
import { getCurrentPlayer } from "./state";

/** Who must act next for the game to progress (may be multiple during race betting). */
export function getRequiredActorIds(state: GameState): string[] {
  if (isGameFinished(state)) {
    return [];
  }

  if (state.pendingTrade) {
    return [state.pendingTrade.toPlayerId];
  }

  if (state.tradeDraft) {
    return [state.tradeDraft.fromPlayerId];
  }

  switch (state.phase) {
    case "debt_decision": {
      const debtor = getDebtActor(state);
      return debtor ? [debtor] : [];
    }
    case "auction": {
      const bidder = state.auction?.activeBidderId;
      return bidder ? [bidder] : [];
    }
    case "card_decision": {
      const cardActor =
        state.pendingCard?.playerId ??
        state.players[state.currentTurnIndex]?.playerId;
      return cardActor ? [cardActor] : [];
    }
    case "salary_negotiation": {
      const negotiator = state.salaryNegotiation?.playerId;
      return negotiator ? [negotiator] : [];
    }
    case "go_race_betting": {
      if (!state.goRace || state.goRace.stage !== "betting") {
        return [];
      }
      return getEligibleRacePlayerIds(state).filter(
        (playerId) => state.goRace!.bets[playerId] === undefined,
      );
    }
    case "go_race":
      // Timers / any client advances the race — not a player decision.
      return [];
    case "tax_decision":
    case "buy_decision":
    case "jail_decision":
    case "roll":
    case "turn_end":
    case "finished":
    default: {
      const current = state.players[state.currentTurnIndex]?.playerId;
      return current ? [current] : [];
    }
  }
}

function pushUnique(actions: GameAction[], action: GameAction): void {
  const key = JSON.stringify(action);
  if (actions.some((entry) => JSON.stringify(entry) === key)) {
    return;
  }
  actions.push(action);
}

function addAssetManagementActions(
  state: GameState,
  actorId: string,
  actions: GameAction[],
): void {
  for (const space of getPlayerProperties(state, actorId)) {
    if (canSellHouse(state, actorId, space)) {
      pushUnique(actions, { type: "sell_house", spaceId: space.id });
    }
    if (canMortgage(state, actorId, space)) {
      pushUnique(actions, { type: "mortgage_property", spaceId: space.id });
    }
    if (canUnmortgage(state, actorId, space)) {
      pushUnique(actions, { type: "unmortgage_property", spaceId: space.id });
    }
  }
}

function addBuildActions(
  state: GameState,
  actorId: string,
  actions: GameAction[],
): void {
  for (const space of getPlayerProperties(state, actorId)) {
    if (canBuildHouse(state, actorId, space)) {
      pushUnique(actions, { type: "build_house", spaceId: space.id });
    }
  }
}

function addLoanActions(
  state: GameState,
  actorId: string,
  actions: GameAction[],
): void {
  const room = loanBorrowRoom(state, actorId);
  if (room >= 1) {
    const debt = state.pendingDebtQueue[0];
    const shortfall =
      state.phase === "debt_decision" && debt && debt.debtorId === actorId
        ? Math.max(
            0,
            debt.amount -
              (state.players.find((p) => p.playerId === actorId)?.cash ?? 0),
          )
        : 0;
    const amount = Math.min(room, shortfall > 0 ? Math.max(50, shortfall) : 50);
    if (canBorrowLoan(state, actorId, amount)) {
      pushUnique(actions, {
        type: "borrow_loan",
        amount,
      });
    }
  }

  if (state.phase !== "roll" && state.phase !== "turn_end") {
    return;
  }

  const balance = getLoanBalance(state, actorId);
  const player = state.players.find((entry) => entry.playerId === actorId);
  if (balance > 0 && player) {
    const repay = Math.min(balance, player.cash);
    if (repay >= 1 && canRepayLoan(state, actorId, repay)) {
      pushUnique(actions, { type: "repay_loan", amount: repay });
    }
  }
}

/**
 * Enumerate legal actions for an actor in the current phase.
 * Management actions at turn_end/roll/debt are included when allowed.
 * Does not include debug actions or open-ended trade drafts.
 */
export function listLegalActions(
  state: GameState,
  actorId: string,
): GameAction[] {
  if (isGameFinished(state)) {
    return [];
  }

  const player = state.players.find((entry) => entry.playerId === actorId);
  if (!player || player.bankrupt) {
    return [];
  }

  const actions: GameAction[] = [];

  if (state.pendingTrade?.toPlayerId === actorId) {
    pushUnique(actions, { type: "accept_trade" });
    pushUnique(actions, { type: "reject_trade" });
    pushUnique(actions, { type: "counter_offer" });
    return actions;
  }

  if (state.pendingTrade?.fromPlayerId === actorId) {
    pushUnique(actions, { type: "cancel_trade" });
    return actions;
  }

  if (state.tradeDraft?.fromPlayerId === actorId) {
    pushUnique(actions, { type: "cancel_trade" });
    return actions;
  }

  switch (state.phase) {
    case "roll": {
      if (getCurrentPlayer(state).playerId !== actorId) {
        return actions;
      }
      if (isInJail(state, actorId)) {
        if (!mustPayJailFine(state, actorId)) {
          pushUnique(actions, { type: "roll_dice" });
        }
        pushUnique(actions, { type: "pay_jail_fine" });
        if (state.auditReleaseHolder.wildcard === actorId) {
          pushUnique(actions, { type: "use_audit_card", deck: "wildcard" });
        }
        if (state.auditReleaseHolder.bailout_fund === actorId) {
          pushUnique(actions, {
            type: "use_audit_card",
            deck: "bailout_fund",
          });
        }
      } else {
        pushUnique(actions, { type: "roll_dice" });
      }
      addAssetManagementActions(state, actorId, actions);
      addBuildActions(state, actorId, actions);
      addLoanActions(state, actorId, actions);
      break;
    }
    case "jail_decision": {
      if (getCurrentPlayer(state).playerId !== actorId) {
        return actions;
      }
      if (!mustPayJailFine(state, actorId)) {
        pushUnique(actions, { type: "roll_dice" });
      }
      pushUnique(actions, { type: "pay_jail_fine" });
      if (state.auditReleaseHolder.wildcard === actorId) {
        pushUnique(actions, { type: "use_audit_card", deck: "wildcard" });
      }
      if (state.auditReleaseHolder.bailout_fund === actorId) {
        pushUnique(actions, { type: "use_audit_card", deck: "bailout_fund" });
      }
      break;
    }
    case "buy_decision": {
      if (getCurrentPlayer(state).playerId !== actorId) {
        return actions;
      }
      if (canBuyPendingSpace(state, actorId)) {
        pushUnique(actions, { type: "buy_property" });
      }
      pushUnique(actions, { type: "start_auction" });
      pushUnique(actions, { type: "pass_property" });
      break;
    }
    case "auction": {
      if (!isAuctionActor(state, actorId)) {
        return actions;
      }
      const highBid = state.auction?.highBid ?? 0;
      const minBid = auctionMinBid(highBid);
      if (player.cash >= minBid) {
        pushUnique(actions, { type: "auction_bid", amount: minBid });
        const mid = Math.min(
          player.cash,
          Math.max(minBid, Math.floor((highBid || minBid) * 1.1)),
        );
        if (mid > minBid) {
          pushUnique(actions, { type: "auction_bid", amount: mid });
        }
        if (player.cash > mid) {
          pushUnique(actions, { type: "auction_bid", amount: player.cash });
        }
      }
      pushUnique(actions, { type: "auction_pass" });
      break;
    }
    case "card_decision": {
      const cardActor =
        state.pendingCard?.playerId ??
        state.players[state.currentTurnIndex]?.playerId;
      if (cardActor === actorId) {
        pushUnique(actions, { type: "acknowledge_card" });
      }
      break;
    }
    case "debt_decision": {
      if (getDebtActor(state) !== actorId) {
        return actions;
      }
      const debt = state.pendingDebtQueue[0];
      if (debt && player.cash >= debt.amount) {
        pushUnique(actions, { type: "pay_debt" });
      }
      addAssetManagementActions(state, actorId, actions);
      addLoanActions(state, actorId, actions);
      if (
        debt &&
        player.cash < debt.amount &&
        !canRaiseCashForDebt(state, actorId) &&
        loanBorrowRoom(state, actorId) < 1
      ) {
        // Attempting pay_debt triggers bankruptcy resolution when broke.
        pushUnique(actions, { type: "pay_debt" });
      }
      break;
    }
    case "tax_decision": {
      if (getCurrentPlayer(state).playerId !== actorId) {
        return actions;
      }
      pushUnique(actions, { type: "pay_tax" });
      pushUnique(actions, { type: "attempt_tax_bribe" });
      break;
    }
    case "salary_negotiation": {
      if (state.salaryNegotiation?.playerId !== actorId) {
        return actions;
      }
      const negotiation = state.salaryNegotiation;
      if (negotiation.selectedRaisePercent == null) {
        const offers = availableSalaryOffers(player.salaryRaisePercent ?? 0);
        for (const offer of offers) {
          pushUnique(actions, {
            type: "select_salary_offer",
            raisePercent: offer.raisePercent,
          });
        }
      } else if (negotiation.dice == null) {
        pushUnique(actions, { type: "roll_salary_negotiation" });
      } else {
        pushUnique(actions, { type: "acknowledge_salary_negotiation" });
      }
      break;
    }
    case "go_race_betting": {
      if (!state.goRace || state.goRace.bets[actorId] !== undefined) {
        return actions;
      }
      if (!getEligibleRacePlayerIds(state).includes(actorId)) {
        return actions;
      }
      pushUnique(actions, { type: "pass_race_bet" });
      for (const color of ["red", "blue", "green"] as const) {
        for (const amount of [10, 25, 50]) {
          if (player.cash >= amount) {
            pushUnique(actions, { type: "place_race_bet", color, amount });
          }
        }
      }
      break;
    }
    case "go_race": {
      pushUnique(actions, { type: "advance_go_race" });
      pushUnique(actions, { type: "finish_go_race" });
      break;
    }
    case "turn_end": {
      if (getCurrentPlayer(state).playerId !== actorId) {
        return actions;
      }
      addBuildActions(state, actorId, actions);
      addAssetManagementActions(state, actorId, actions);
      addLoanActions(state, actorId, actions);
      pushUnique(actions, { type: "end_turn" });
      break;
    }
    default:
      break;
  }

  return actions;
}

/** List price of the pending purchasable space, if any. */
export function getPendingPurchasePrice(state: GameState): number | null {
  if (!state.pendingSpaceId) {
    return null;
  }
  const space =
    BOARD_BY_ID[state.pendingSpaceId] ?? getDeedById(state.pendingSpaceId);
  if (!space || space.price == null) {
    return null;
  }
  return space.price;
}
