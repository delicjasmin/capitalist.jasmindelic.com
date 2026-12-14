import { getGroupSellRefund } from "@repo/engine/buildings";
import { getPendingPurchasePrice, listLegalActions } from "@repo/engine";
import {
  getDeedById,
  JAIL_FINE,
  mortgageValue,
  PROPERTY_GROUPS,
  RACE_COLORS,
  taxBribeAmount,
  unmortgageCost,
} from "@repo/shared";
import type { GameAction, GameState, PropertyGroup } from "@repo/types";
import {
  cashAskForMonopolyDeed,
  deedListPrice,
  deedTradeValue,
  findMonopolyCompletionTarget,
  shouldAcceptTrade,
} from "./trade-value";

export type BotRng = () => number;

const DEFAULT_CASH_RESERVE = 200;
/** Cash kept back when buying the street that finishes a color set. */
const MONOPOLY_CASH_RESERVE = 100;
/** Turns to wait before pitching the same street again after giving up. */
const TRADE_RETRY_TURNS = 4;

interface TradeCooldown {
  seenTurn: number;
  untilTurn: number;
}

const tradeCooldown = new Map<string, TradeCooldown>();

function tradeCooldownKey(actorId: string, spaceId: string): string {
  return `${actorId}:${spaceId}`;
}

function tradeIsCooling(
  actorId: string,
  spaceId: string,
  turn: number,
): boolean {
  const key = tradeCooldownKey(actorId, spaceId);
  const entry = tradeCooldown.get(key);
  if (!entry) {
    return false;
  }
  if (turn < entry.seenTurn) {
    tradeCooldown.delete(key);
    return false;
  }
  return turn < entry.untilTurn;
}

function coolTrade(actorId: string, spaceId: string, turn: number): void {
  tradeCooldown.set(tradeCooldownKey(actorId, spaceId), {
    seenTurn: turn,
    untilTurn: turn + TRADE_RETRY_TURNS,
  });
}

/** Test hook. Cooldowns live for the page session, not in the game snapshot. */
export function resetTradeMemory(): void {
  tradeCooldown.clear();
}

function monopolyPurchaseOffer(
  targetPlayerId: string,
  spaceId: string,
  offerCash: number,
): GameAction {
  return {
    type: "propose_trade",
    toPlayerId: targetPlayerId,
    offerCash,
    requestCash: 0,
    offerProperties: [],
    requestProperties: [spaceId],
    offerAuditRelease: emptyAudit(),
    requestAuditRelease: emptyAudit(),
  };
}

/**
 * After a cash-for-street bid is rejected, jump to the seller's ask once.
 * A bid that still would not clear that ask is not sent.
 */
function raisedMonopolyOffer(
  state: GameState,
  actorId: string,
  cash: number,
): GameAction | null {
  const draft = state.tradeDraft;
  const prefilled = draft?.prefilled;
  if (
    !draft ||
    draft.fromPlayerId !== actorId ||
    draft.isCounter ||
    !prefilled
  ) {
    return null;
  }
  if (
    prefilled.fromProperties.length > 0 ||
    prefilled.toProperties.length !== 1 ||
    prefilled.toCash > 0
  ) {
    return null;
  }

  const spaceId = prefilled.toProperties[0]!;
  const price = deedListPrice(spaceId);
  if (price <= 0) {
    return null;
  }

  const ask = cashAskForMonopolyDeed(state, draft.toPlayerId, spaceId);
  const nextCash = Math.min(affordableMonopolyCash(cash), ask);
  if (nextCash <= prefilled.fromCash || nextCash < ask) {
    return null;
  }

  return monopolyPurchaseOffer(draft.toPlayerId, spaceId, nextCash);
}

function affordableMonopolyCash(cash: number): number {
  return cash - MONOPOLY_CASH_RESERVE;
}

function pick<T>(items: T[], rng: BotRng): T | null {
  if (items.length === 0) {
    return null;
  }
  const index = Math.min(items.length - 1, Math.floor(rng() * items.length));
  return items[index] ?? null;
}

function findAction(
  actions: GameAction[],
  predicate: (action: GameAction) => boolean,
): GameAction | null {
  return actions.find(predicate) ?? null;
}

function emptyAudit() {
  return { wildcard: false, bailout_fund: false } as const;
}

function richestOpponentCash(state: GameState, actorId: string): number {
  let max = 0;
  for (const player of state.players) {
    if (player.playerId === actorId || player.bankrupt) {
      continue;
    }
    if (player.cash > max) {
      max = player.cash;
    }
  }
  return max;
}

function auctionCeiling(
  cash: number,
  listPrice: number,
  richest: number,
): number {
  const keep = Math.min(60, Math.floor(cash * 0.12));
  let max = Math.max(0, Math.min(cash - keep, Math.floor(listPrice * 1.05)));
  if (richest >= cash * 2 && richest > 150) {
    max = Math.min(max, Math.floor(listPrice * 0.45));
  }
  return max;
}

function deedProceeds(state: GameState, action: GameAction): number | null {
  if (action.type === "borrow_loan") {
    return action.amount;
  }
  if (action.type === "mortgage_property") {
    const space = getDeedById(action.spaceId);
    return space ? mortgageValue(space.price) : null;
  }
  if (action.type === "sell_house") {
    const space = getDeedById(action.spaceId);
    if (!space || space.kind !== "property") {
      return null;
    }
    return getGroupSellRefund(space.group);
  }
  return null;
}

function mortgageStreetPenalty(
  state: GameState,
  actorId: string,
  spaceId: string,
): number {
  const space = getDeedById(spaceId);
  if (!space) {
    return 0;
  }
  const ids = PROPERTY_GROUPS[space.group].spaceIds;
  const ownedAll = ids.every((id) => state.ownership[id] === actorId);
  const hasBuildings = ids.some((id) => (state.buildings[id] ?? 0) > 0);
  let penalty = 0;
  if (ownedAll) {
    penalty += 450;
  }
  if (hasBuildings) {
    penalty += 350;
  }
  if (space.kind === "railroad" || space.kind === "utility") {
    penalty -= 50;
  }
  return penalty;
}

function pickRaiseCashAction(
  state: GameState,
  actorId: string,
  shortfall: number,
  actions: GameAction[],
): GameAction | null {
  let best: GameAction | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const action of actions) {
    const proceeds = deedProceeds(state, action);
    if (proceeds == null || proceeds <= 0) {
      continue;
    }

    const overshoot = Math.max(0, proceeds - shortfall);
    const uncovered = Math.max(0, shortfall - proceeds);
    let score = overshoot + uncovered * 8;

    if (action.type === "sell_house") {
      score += shortfall <= 80 ? 120 : 40;
    }
    if (action.type === "mortgage_property") {
      score += mortgageStreetPenalty(state, actorId, action.spaceId);
    }
    if (action.type === "borrow_loan") {
      score += 8;
    }

    if (score < bestScore) {
      bestScore = score;
      best = action;
    }
  }

  return best;
}

function pickStrategicUnmortgage(
  state: GameState,
  actorId: string,
  cash: number,
  actions: GameAction[],
): GameAction | null {
  const candidates = actions.filter(
    (action): action is Extract<GameAction, { type: "unmortgage_property" }> =>
      action.type === "unmortgage_property",
  );

  let best: GameAction | null = null;
  let bestMortgagedLeft = Number.POSITIVE_INFINITY;

  for (const action of candidates) {
    const space = getDeedById(action.spaceId);
    if (!space || space.kind !== "property") {
      continue;
    }
    const group = space.group as PropertyGroup;
    const ids = PROPERTY_GROUPS[group].spaceIds;
    if (!ids.every((id) => state.ownership[id] === actorId)) {
      continue;
    }
    const cost = unmortgageCost(space.price);
    if (cash - cost < DEFAULT_CASH_RESERVE) {
      continue;
    }
    const mortgagedLeft = ids.filter(
      (id) => id !== action.spaceId && state.mortgaged[id],
    ).length;
    if (mortgagedLeft < bestMortgagedLeft) {
      bestMortgagedLeft = mortgagedLeft;
      best = action;
    }
  }

  return best;
}

function pendingDeedCompletesSet(state: GameState, actorId: string): boolean {
  const spaceId = state.pendingSpaceId;
  if (!spaceId) {
    return false;
  }
  const space = getDeedById(spaceId);
  if (!space || space.kind !== "property") {
    return false;
  }
  const ids = PROPERTY_GROUPS[space.group].spaceIds;
  return ids.every((id) => id === spaceId || state.ownership[id] === actorId);
}

/**
 * Scripted heuristic bot. Prefers safe progression actions; never invents
 * illegal moves for phase actions — trade proposes are constructed carefully.
 */
export function chooseAction(
  state: GameState,
  actorId: string,
  rng: BotRng = Math.random,
): GameAction | null {
  const actions = listLegalActions(state, actorId);
  if (
    actions.length === 0 &&
    !state.pendingTrade &&
    state.phase !== "turn_end"
  ) {
    return null;
  }

  const player = state.players.find((entry) => entry.playerId === actorId);
  if (!player) {
    return null;
  }

  if (state.pendingTrade?.toPlayerId === actorId) {
    if (shouldAcceptTrade(state, state.pendingTrade, actorId)) {
      return (
        findAction(actions, (a) => a.type === "accept_trade") ??
        ({ type: "accept_trade" } satisfies GameAction)
      );
    }
    return (
      findAction(actions, (a) => a.type === "reject_trade") ??
      ({ type: "reject_trade" } satisfies GameAction)
    );
  }

  if (state.pendingTrade?.fromPlayerId === actorId) {
    return findAction(actions, (a) => a.type === "cancel_trade") ?? actions[0]!;
  }

  if (state.tradeDraft?.fromPlayerId === actorId) {
    const raised = raisedMonopolyOffer(state, actorId, player.cash);
    if (raised) {
      return raised;
    }
    const spaceId = state.tradeDraft.prefilled?.toProperties[0];
    if (
      spaceId &&
      state.tradeDraft.prefilled?.fromProperties.length === 0 &&
      state.tradeDraft.prefilled.toProperties.length === 1
    ) {
      coolTrade(actorId, spaceId, state.turnNumber);
    }
    return findAction(actions, (a) => a.type === "cancel_trade") ?? actions[0]!;
  }

  if (actions.length === 0) {
    return null;
  }

  switch (state.phase) {
    case "card_decision":
      return (
        findAction(actions, (a) => a.type === "acknowledge_card") ?? actions[0]!
      );

    case "roll":
    case "jail_decision": {
      const mustPay = actions.every(
        (a) =>
          a.type === "pay_jail_fine" ||
          a.type === "use_audit_card" ||
          a.type === "sell_house" ||
          a.type === "mortgage_property" ||
          a.type === "borrow_loan" ||
          a.type === "repay_loan" ||
          a.type === "unmortgage_property" ||
          a.type === "build_house",
      );

      if (actorId in state.jail) {
        const card = findAction(actions, (a) => a.type === "use_audit_card");
        if (card && (mustPay || player.cash < JAIL_FINE * 2)) {
          return card;
        }
        if (mustPay || player.cash >= DEFAULT_CASH_RESERVE + JAIL_FINE) {
          const pay = findAction(actions, (a) => a.type === "pay_jail_fine");
          if (pay) {
            return pay;
          }
        }
        const roll = findAction(actions, (a) => a.type === "roll_dice");
        if (roll) {
          return roll;
        }
        return (
          findAction(actions, (a) => a.type === "pay_jail_fine") ??
          card ??
          actions[0]!
        );
      }

      const unmortgage = pickStrategicUnmortgage(
        state,
        actorId,
        player.cash,
        actions,
      );
      if (unmortgage) {
        return unmortgage;
      }

      return findAction(actions, (a) => a.type === "roll_dice") ?? actions[0]!;
    }

    case "buy_decision": {
      const price = getPendingPurchasePrice(state) ?? 0;
      const buy = findAction(actions, (a) => a.type === "buy_property");
      const richest = richestOpponentCash(state, actorId);
      const completes = pendingDeedCompletesSet(state, actorId);

      if (
        buy &&
        player.cash >= price &&
        (completes || player.cash - price >= 80)
      ) {
        return buy;
      }

      const auction = findAction(actions, (a) => a.type === "start_auction");
      const ceiling = auctionCeiling(player.cash, price, richest);
      const outgunned = richest >= player.cash * 2 && player.cash < price;
      const canCompete = ceiling >= 25 && !outgunned;

      if (auction && canCompete && (completes || rng() < 0.7)) {
        return auction;
      }

      return (
        findAction(actions, (a) => a.type === "pass_property") ??
        auction ??
        buy ??
        actions[0]!
      );
    }

    case "auction": {
      const price = getPendingPurchasePrice(state) ?? 0;
      const highBid = state.auction?.highBid ?? 0;
      const richest = richestOpponentCash(state, actorId);
      const completes = pendingDeedCompletesSet(state, actorId);
      let maxBid = auctionCeiling(player.cash, price, richest);
      if (completes) {
        maxBid = Math.max(
          maxBid,
          Math.min(player.cash - 20, Math.floor(price * 1.25)),
        );
      }
      const bids = actions.filter(
        (a): a is Extract<GameAction, { type: "auction_bid" }> =>
          a.type === "auction_bid" && a.amount <= maxBid && a.amount > highBid,
      );
      if (bids.length > 0 && maxBid > highBid) {
        return bids.reduce((best, bid) =>
          bid.amount < best.amount ? bid : best,
        );
      }
      return (
        findAction(actions, (a) => a.type === "auction_pass") ?? actions[0]!
      );
    }

    case "tax_decision": {
      const bribe = findAction(actions, (a) => a.type === "attempt_tax_bribe");
      const taxAmount = state.taxBribe?.taxAmount ?? 0;
      const bribeCost = taxBribeAmount(taxAmount);
      const fragile = player.cash < bribeCost + 80 || actorId in state.jail;
      if (bribe && !fragile && rng() < 0.62) {
        return bribe;
      }
      return (
        findAction(actions, (a) => a.type === "pay_tax") ?? bribe ?? actions[0]!
      );
    }

    case "debt_decision": {
      const debt = state.pendingDebtQueue[0];
      if (debt && player.cash >= debt.amount) {
        return findAction(actions, (a) => a.type === "pay_debt") ?? actions[0]!;
      }
      const shortfall = debt ? Math.max(0, debt.amount - player.cash) : 0;
      const raise = pickRaiseCashAction(state, actorId, shortfall, actions);
      if (raise) {
        return raise;
      }
      return findAction(actions, (a) => a.type === "pay_debt") ?? actions[0]!;
    }

    case "salary_negotiation": {
      if (state.salaryNegotiation?.selectedRaisePercent == null) {
        const offers = actions.filter(
          (a): a is Extract<GameAction, { type: "select_salary_offer" }> =>
            a.type === "select_salary_offer",
        );
        const safe =
          offers.find((o) => o.raisePercent === 5) ??
          offers.find((o) => o.raisePercent === 10) ??
          offers[0];
        return safe ?? actions[0]!;
      }
      if (state.salaryNegotiation.dice == null) {
        return (
          findAction(actions, (a) => a.type === "roll_salary_negotiation") ??
          actions[0]!
        );
      }
      return (
        findAction(
          actions,
          (a) => a.type === "acknowledge_salary_negotiation",
        ) ?? actions[0]!
      );
    }

    case "go_race_betting": {
      const spendable = player.cash - DEFAULT_CASH_RESERVE;
      if (spendable >= 10 && rng() < 0.55) {
        const amounts = [10, 25, 50].filter((amount) => amount <= spendable);
        const amount = pick(amounts, rng);
        const color = pick([...RACE_COLORS], rng);
        if (amount && color) {
          const bet = findAction(
            actions,
            (a) =>
              a.type === "place_race_bet" &&
              a.amount === amount &&
              a.color === color,
          );
          if (bet) {
            return bet;
          }
          return { type: "place_race_bet", color, amount };
        }
      }
      return (
        findAction(actions, (a) => a.type === "pass_race_bet") ?? actions[0]!
      );
    }

    case "go_race":
      return (
        findAction(actions, (a) => a.type === "finish_go_race") ??
        findAction(actions, (a) => a.type === "advance_go_race") ??
        actions[0]!
      );

    case "turn_end": {
      const unmortgage = pickStrategicUnmortgage(
        state,
        actorId,
        player.cash,
        actions,
      );
      if (unmortgage) {
        return unmortgage;
      }

      const build = findAction(actions, (a) => a.type === "build_house");
      if (build && player.cash > DEFAULT_CASH_RESERVE + 100) {
        return build;
      }

      if (!state.pendingTrade && !state.tradeDraft && rng() < 0.35) {
        const target = findMonopolyCompletionTarget(state, actorId);
        if (
          target &&
          !tradeIsCooling(actorId, target.spaceId, state.turnNumber)
        ) {
          const value = deedTradeValue(state, target.spaceId);
          const ask = cashAskForMonopolyDeed(
            state,
            target.targetPlayerId,
            target.spaceId,
          );
          const affordable = affordableMonopolyCash(player.cash);
          const opening = Math.min(
            affordable,
            Math.max(value, Math.round((value + ask) / 2)),
          );
          if (value > 0 && affordable >= ask && opening >= value) {
            return monopolyPurchaseOffer(
              target.targetPlayerId,
              target.spaceId,
              opening,
            );
          }
        }
      }

      return findAction(actions, (a) => a.type === "end_turn") ?? actions[0]!;
    }

    default:
      return pick(actions, rng);
  }
}
