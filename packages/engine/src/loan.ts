import {
  getPropertyMeta,
  getSpaceById,
  LOAN_CEILING,
  LOAN_LTV,
  loanInterestDue,
  mortgageValue,
} from "@repo/shared";
import type { GameState } from "@repo/types";
import { getPlayerProperties } from "./properties";
import { chargePlayer, creditPlayer } from "./rent";
import { cloneState, updatePlayer } from "./state";

export function getLoanBalance(state: GameState, playerId: string): number {
  return state.loans[playerId] ?? 0;
}

/** Mortgage value of unmortgaged deeds + half of invested building cost. */
export function loanCollateralValue(
  state: GameState,
  playerId: string,
): number {
  let total = 0;

  for (const spaceId of getPlayerProperties(state, playerId)) {
    if (state.mortgaged[spaceId]) {
      continue;
    }

    const space = getSpaceById(spaceId);
    if (!space?.price) {
      continue;
    }

    total += mortgageValue(space.price);

    const level = state.buildings[spaceId] ?? 0;
    if (level > 0 && space.kind === "property") {
      const meta = getPropertyMeta(spaceId);
      if (meta) {
        total += Math.floor((level * meta.houseCost) / 2);
      }
    }
  }

  return total;
}

export function loanCreditLimit(state: GameState, playerId: string): number {
  const fromCollateral = Math.floor(loanCollateralValue(state, playerId) * LOAN_LTV);
  return Math.min(LOAN_CEILING, fromCollateral);
}

/** How much more can be borrowed right now (option A: outstanding can exceed if equity drops). */
export function loanBorrowRoom(state: GameState, playerId: string): number {
  return Math.max(0, loanCreditLimit(state, playerId) - getLoanBalance(state, playerId));
}

export function canBorrowLoan(
  state: GameState,
  playerId: string,
  amount: number,
): boolean {
  if (!Number.isInteger(amount) || amount < 1) {
    return false;
  }

  const player = state.players.find((entry) => entry.playerId === playerId);
  if (!player || player.bankrupt) {
    return false;
  }

  return amount <= loanBorrowRoom(state, playerId);
}

export function canRepayLoan(
  state: GameState,
  playerId: string,
  amount: number,
): boolean {
  if (!Number.isInteger(amount) || amount < 1) {
    return false;
  }

  const balance = getLoanBalance(state, playerId);
  if (balance <= 0) {
    return false;
  }

  const player = state.players.find((entry) => entry.playerId === playerId);
  if (!player || player.bankrupt) {
    return false;
  }

  return amount <= balance && amount <= player.cash;
}

export function borrowLoan(
  state: GameState,
  playerId: string,
  amount: number,
): GameState {
  if (!canBorrowLoan(state, playerId, amount)) {
    throw new Error("Cannot borrow that amount");
  }

  let next = creditPlayer(state, playerId, amount);
  next = cloneState(next);
  next.loans[playerId] = getLoanBalance(next, playerId) + amount;
  return next;
}

export function repayLoan(
  state: GameState,
  playerId: string,
  amount: number,
): GameState {
  if (!canRepayLoan(state, playerId, amount)) {
    throw new Error("Cannot repay that amount");
  }

  let next = chargePlayer(state, playerId, amount);
  next = cloneState(next);
  const remaining = getLoanBalance(next, playerId) - amount;
  if (remaining <= 0) {
    delete next.loans[playerId];
  } else {
    next.loans[playerId] = remaining;
  }
  return next;
}

/** Apply PAYDAY loan interest: salary is credited, then interest taken from cash. */
export function applyPaydayWithLoanInterest(
  state: GameState,
  playerId: string,
  salary: number,
): GameState {
  const balance = getLoanBalance(state, playerId);
  const interest = loanInterestDue(balance);
  const player = state.players.find((entry) => entry.playerId === playerId);

  if (!player) {
    throw new Error(`Player not found: ${playerId}`);
  }

  // Cap guarantees interest ≤ $50 ≤ min salary $200, but clamp defensively.
  const charged = Math.min(interest, salary + Math.max(0, player.cash));
  return updatePlayer(state, playerId, {
    cash: player.cash + salary - charged,
  });
}
