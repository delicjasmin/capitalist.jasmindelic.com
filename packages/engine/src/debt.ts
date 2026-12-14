import type { GameState, PendingDebt, TurnPhase } from "@repo/types";
import { declareBankruptcy } from "./bankruptcy";
import { canMortgage, canSellHouse } from "./buildings";
import { getPlayerProperties } from "./properties";
import { transferDebtPayment } from "./vault";
import { resolveGameEnd, isGameFinished } from "./game-end";
import { isInJail, releaseFromJail, sendToJail } from "./jail";
import { chargePlayer, transferCash } from "./rent";
import { cloneState, getCurrentPlayer, getNextTurnIndex } from "./state";

export function getDebtActor(state: GameState): string | null {
  return state.pendingDebtQueue[0]?.debtorId ?? null;
}

export function hasPendingDebt(state: GameState): boolean {
  return state.pendingDebtQueue.length > 0;
}

export function canManageAssets(state: GameState, playerId: string): boolean {
  if (state.phase === "debt_decision") {
    return getDebtActor(state) === playerId;
  }

  if (state.phase !== "turn_end" && state.phase !== "roll") {
    return false;
  }

  return state.players[state.currentTurnIndex]?.playerId === playerId;
}

export function applyPendingTaxJail(state: GameState): GameState {
  if (state.pendingDebtQueue.length > 0) {
    return state;
  }

  if (!state.pendingTaxJail && !state.taxBribe) {
    return state;
  }

  let next = cloneState(state);
  const jailPlayerId = next.pendingTaxJail;
  next.pendingTaxJail = null;
  next.taxBribe = null;

  if (jailPlayerId) {
    next = sendToJail(next, jailPlayerId);
  }

  next.phase = "turn_end";
  return finalizeTurnPhase(next);
}

export function enqueueDebts(
  state: GameState,
  debts: PendingDebt[],
  resumePhase: TurnPhase | null = null,
): GameState {
  if (debts.length === 0) {
    return state;
  }

  let next = cloneState(state);
  next.pendingDebtQueue = [...next.pendingDebtQueue, ...debts];

  if (resumePhase !== null && next.resumePhase === null) {
    next.resumePhase = resumePhase;
  }

  return processDebtQueueHead(next);
}

export function enqueueDebt(
  state: GameState,
  debt: PendingDebt,
  resumePhase: TurnPhase | null = null,
): GameState {
  return enqueueDebts(state, [debt], resumePhase);
}

function canRaiseCashForDebt(state: GameState, playerId: string): boolean {
  for (const space of getPlayerProperties(state, playerId)) {
    if (canSellHouse(state, playerId, space)) {
      return true;
    }

    if (canMortgage(state, playerId, space)) {
      return true;
    }
  }

  return false;
}

export { canRaiseCashForDebt };

export function advanceToNextTurn(state: GameState): GameState {
  let next = cloneState(state);
  next.currentTurnIndex = getNextTurnIndex(state);
  next.lastDiceRoll = null;
  next.pendingSpaceId = null;
  next.consecutiveDoubles = 0;
  next.tradeDraft = null;
  next.taxBribe = null;
  next.pendingTaxJail = null;
  next.turnNumber += 1;

  const current = getCurrentPlayer(next);
  if (isInJail(next, current.playerId)) {
    next.phase = "jail_decision";
  } else {
    next.phase = "roll";
  }

  return next;
}

function resolveBankruptcyForUnpayableDebt(state: GameState): GameState {
  const debt = state.pendingDebtQueue[0];

  if (!debt) {
    return state;
  }

  let next = declareBankruptcy(state, debt.debtorId, debt.creditorId);
  next = drainQueueHead(next);
  next = resolveGameEnd(next);

  if (isGameFinished(next)) {
    return next;
  }

  if (next.pendingDebtQueue.length > 0) {
    next.phase = "debt_decision";
    return processDebtQueueHead(next);
  }

  // Bankrupt players cannot end their own turn — advance immediately so
  // games with 3+ players do not stall on the eliminated player.
  const current = getCurrentPlayer(next);
  if (current.bankrupt) {
    next.resumePhase = null;
    return advanceToNextTurn(next);
  }

  const resume = next.resumePhase;
  next.resumePhase = null;
  next.phase = resume ?? "turn_end";
  return finalizeTurnPhase(next);
}

export function resolveUnpayableDebtState(state: GameState): GameState {
  if (state.phase !== "debt_decision" || state.pendingDebtQueue.length === 0) {
    return state;
  }

  const debt = state.pendingDebtQueue[0];

  if (!debt) {
    return state;
  }

  const player = state.players.find(
    (entry) => entry.playerId === debt.debtorId,
  );

  if (!player || player.bankrupt) {
    return state;
  }

  if (player.cash >= debt.amount) {
    let next = settleDebtPayment(state, debt, debt.amount);
    if (debt.reason === "jail") {
      next = releaseFromJail(next, debt.debtorId);
    }
    return resumeAfterDebt(next);
  }

  if (canRaiseCashForDebt(state, debt.debtorId)) {
    return state;
  }

  return resolveBankruptcyForUnpayableDebt(state);
}

export function maybeBankruptAfterDebtAssetChange(
  state: GameState,
  actorId: string,
): GameState {
  if (state.phase !== "debt_decision") {
    return state;
  }

  const debt = state.pendingDebtQueue[0];

  if (!debt || debt.debtorId !== actorId) {
    return state;
  }

  const player = state.players.find((entry) => entry.playerId === actorId);

  if (!player || player.bankrupt) {
    return state;
  }

  // Raising cash via sell/mortgage should settle immediately once covered —
  // same as processDebtQueueHead — so proceeds are not left in the balance.
  if (player.cash >= debt.amount) {
    let next = settleDebtPayment(state, debt, debt.amount);
    if (debt.reason === "jail") {
      next = releaseFromJail(next, actorId);
    }
    return resumeAfterDebt(next);
  }

  if (canRaiseCashForDebt(state, actorId)) {
    return state;
  }

  return resolveBankruptcyForUnpayableDebt(state);
}

function settleDebtPayment(
  state: GameState,
  debt: PendingDebt,
  amount: number,
): GameState {
  if (debt.creditorId) {
    return transferCash(state, debt.debtorId, debt.creditorId, amount);
  }

  // Only board-tax payments feed The Vault; other bank sinks just leave cash.
  if (debt.reason === "tax") {
    return transferDebtPayment(state, debt.debtorId, amount);
  }

  return chargePlayer(state, debt.debtorId, amount);
}

function drainQueueHead(state: GameState): GameState {
  const next = cloneState(state);
  next.pendingDebtQueue = next.pendingDebtQueue.slice(1);
  return next;
}

function resumeAfterDebt(state: GameState): GameState {
  let next = drainQueueHead(state);

  if (next.pendingDebtQueue.length > 0) {
    next.phase = "debt_decision";
    return next;
  }

  if (next.pendingTaxJail) {
    return applyPendingTaxJail(next);
  }

  if (next.taxBribe?.caught === false) {
    return applyPendingTaxJail(next);
  }

  const resume = next.resumePhase;
  next.resumePhase = null;

  if (resume) {
    next.phase = resume;
    return next;
  }

  next.phase = "turn_end";
  return finalizeTurnPhase(next);
}

export function processDebtQueueHead(state: GameState): GameState {
  const debt = state.pendingDebtQueue[0];

  if (!debt) {
    return state;
  }

  const player = state.players.find(
    (entry) => entry.playerId === debt.debtorId,
  );

  if (!player || player.bankrupt) {
    return resumeAfterDebt(state);
  }

  if (player.cash >= debt.amount) {
    let next = settleDebtPayment(state, debt, debt.amount);
    return resumeAfterDebt(next);
  }

  const next = cloneState(state);
  next.phase = "debt_decision";
  return next;
}

export function payPendingDebt(state: GameState, actorId: string): GameState {
  const debt = state.pendingDebtQueue[0];

  if (!debt || state.phase !== "debt_decision") {
    throw new Error("No debt payment due");
  }

  if (debt.debtorId !== actorId) {
    throw new Error("Not your debt to pay");
  }

  const player = state.players.find((entry) => entry.playerId === actorId);

  if (!player) {
    throw new Error(`Player not found: ${actorId}`);
  }

  if (player.cash < debt.amount) {
    if (canRaiseCashForDebt(state, actorId)) {
      throw new Error("Insufficient cash — sell assets first");
    }

    return resolveBankruptcyForUnpayableDebt(state);
  }

  let next = settleDebtPayment(state, debt, debt.amount);

  if (debt.reason === "jail") {
    next = releaseFromJail(next, actorId);
  }

  return resumeAfterDebt(next);
}

export function tryChargeDebt(
  state: GameState,
  debtorId: string,
  amount: number,
  reason: PendingDebt["reason"],
  creditorId: string | null,
  resumePhase: TurnPhase | null = null,
  spaceId?: string,
): GameState {
  if (amount <= 0) {
    return state;
  }

  return enqueueDebt(
    state,
    { debtorId, creditorId, amount, reason, spaceId },
    resumePhase,
  );
}

export function finalizeTurnPhase(state: GameState): GameState {
  if (state.phase !== "turn_end" || hasPendingDebt(state)) {
    return state;
  }

  const rolledDoubles =
    state.lastDiceRoll !== null &&
    state.lastDiceRoll[0] === state.lastDiceRoll[1];

  return maybeGrantExtraRoll(state, rolledDoubles);
}

function maybeGrantExtraRoll(
  state: GameState,
  rolledDoubles: boolean,
): GameState {
  if (!rolledDoubles || state.consecutiveDoubles >= 3) {
    return state;
  }

  const blockingPhases: GameState["phase"][] = [
    "buy_decision",
    "auction",
    "card_decision",
    "debt_decision",
    "tax_decision",
    "jail_decision",
    "salary_negotiation",
  ];

  if (blockingPhases.includes(state.phase)) {
    return state;
  }

  const currentPlayer = getCurrentPlayer(state);
  if (isInJail(state, currentPlayer.playerId)) {
    return state;
  }

  const next = cloneState(state);
  next.phase = "roll";
  return next;
}
