import { getSpace, isPurchasable } from "@repo/shared";
import type { GameState } from "@repo/types";
import { drawAndApplyCard } from "./cards";
import { collectFreeParkingPot, chargeToPot } from "./free-parking";
import { isInJail, sendToJail } from "./jail";
import { canMortgage, canSellHouse } from "./buildings";
import { computeRent, transferCash } from "./rent";
import { cloneState } from "./state";

interface ResolveOptions {
  rentMultiplier?: number;
}

function tryPayRent(
  state: GameState,
  playerId: string,
  spaceId: string,
  ownerId: string,
  rentMultiplier = 1,
): GameState {
  let rent = computeRent(state, spaceId, ownerId) * rentMultiplier;
  const player = state.players.find((entry) => entry.playerId === playerId);

  if (!player) {
    throw new Error(`Player not found: ${playerId}`);
  }

  if (player.cash >= rent) {
    let next = transferCash(state, playerId, ownerId, rent);
    next.pendingRent = null;
    next.phase = "turn_end";
    return finalizeTurnPhase(next);
  }

  const next = cloneState(state);
  next.phase = "rent_decision";
  next.pendingRent = { spaceId, amount: rent, ownerId };
  return next;
}

export function resolveLanding(
  state: GameState,
  playerId: string,
  options: ResolveOptions = {},
): GameState {
  const player = state.players.find((entry) => entry.playerId === playerId);

  if (!player) {
    throw new Error(`Player not found: ${playerId}`);
  }

  const space = getSpace(player.position);
  let next = cloneState(state);
  next.pendingSpaceId = space.id;
  next.pendingRent = null;

  switch (space.kind) {
    case "go":
    case "jail":
      next.phase = "turn_end";
      return finalizeTurnPhase(next);

    case "free_parking": {
      next = collectFreeParkingPot(next, playerId);
      next.phase = "turn_end";
      return finalizeTurnPhase(next);
    }

    case "chance":
      return drawAndApplyCard(next, playerId, "chance");

    case "community_chest":
      return drawAndApplyCard(next, playerId, "community");

    case "go_to_jail":
      next = sendToJail(next, playerId);
      next.phase = "turn_end";
      return finalizeTurnPhase(next);

    case "tax": {
      const amount = space.taxAmount ?? 0;
      next = chargeToPot(next, playerId, amount);
      next.phase = "turn_end";
      return finalizeTurnPhase(next);
    }

    case "property":
    case "railroad":
    case "utility": {
      const ownerId = next.ownership[space.id];

      if (!ownerId) {
        next.phase = "buy_decision";
        return next;
      }

      if (ownerId === playerId) {
        next.phase = "turn_end";
        return finalizeTurnPhase(next);
      }

      if (next.mortgaged[space.id]) {
        next.phase = "turn_end";
        return finalizeTurnPhase(next);
      }

      return tryPayRent(
        next,
        playerId,
        space.id,
        ownerId,
        options.rentMultiplier ?? 1,
      );
    }

    default:
      next.phase = "turn_end";
      return next;
  }
}

export function canBuyPendingSpace(state: GameState, playerId: string): boolean {
  if (state.phase !== "buy_decision" || !state.pendingSpaceId) {
    return false;
  }

  if (isInJail(state, playerId)) {
    return false;
  }

  const space = getSpace(
    state.players.find((player) => player.playerId === playerId)?.position ?? -1,
  );

  if (space.id !== state.pendingSpaceId || !isPurchasable(space)) {
    return false;
  }

  if (state.ownership[space.id]) {
    return false;
  }

  const player = state.players.find((entry) => entry.playerId === playerId);
  if (!player || player.bankrupt) {
    return false;
  }

  return player.cash >= (space.price ?? 0);
}

function canRaiseCashForRent(state: GameState, playerId: string): boolean {
  for (const [spaceId, ownerId] of Object.entries(state.ownership)) {
    if (ownerId !== playerId) {
      continue;
    }

    if (canSellHouse(state, playerId, spaceId)) {
      return true;
    }

    if (canMortgage(state, playerId, spaceId)) {
      return true;
    }
  }

  return false;
}

export function payPendingRent(state: GameState, playerId: string): GameState {
  const pending = state.pendingRent;

  if (!pending || state.phase !== "rent_decision") {
    throw new Error("No rent payment due");
  }

  const player = state.players.find((entry) => entry.playerId === playerId);

  if (!player) {
    throw new Error(`Player not found: ${playerId}`);
  }

  if (player.cash < pending.amount) {
    if (canRaiseCashForRent(state, playerId)) {
      throw new Error("Insufficient cash to pay rent — sell assets first");
    }

    let next = transferCash(state, playerId, pending.ownerId, player.cash);
    next = cloneState(next);
    next.players = next.players.map((entry) =>
      entry.playerId === playerId ? { ...entry, cash: 0, bankrupt: true } : entry,
    );
    next.pendingRent = null;
    next.phase = "turn_end";
    return finalizeTurnPhase(next);
  }

  let next = transferCash(state, playerId, pending.ownerId, pending.amount);
  next.pendingRent = null;
  next.phase = "turn_end";
  return finalizeTurnPhase(next);
}

export function finalizeTurnPhase(state: GameState): GameState {
  if (state.phase !== "turn_end") {
    return state;
  }

  const rolledDoubles =
    state.lastDiceRoll !== null &&
    state.lastDiceRoll[0] === state.lastDiceRoll[1];

  return maybeGrantExtraRoll(state, rolledDoubles);
}

export function maybeGrantExtraRoll(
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
    "rent_decision",
    "jail_decision",
  ];

  if (blockingPhases.includes(state.phase)) {
    return state;
  }

  const next = cloneState(state);
  next.phase = "roll";
  return next;
}
