import { getSpace, isPurchasable } from "@repo/shared";
import type { GameState } from "@repo/types";
import { drawAndApplyCard } from "./cards";
import { isInJail, sendToJail } from "./jail";
import { computeRent, chargePlayer, transferCash } from "./rent";
import { cloneState } from "./state";

export function resolveLanding(
  state: GameState,
  playerId: string,
): GameState {
  const player = state.players.find((entry) => entry.playerId === playerId);

  if (!player) {
    throw new Error(`Player not found: ${playerId}`);
  }

  const space = getSpace(player.position);
  let next = cloneState(state);
  next.pendingSpaceId = space.id;

  switch (space.kind) {
    case "go":
    case "free_parking":
    case "jail":
      next.phase = "turn_end";
      return next;

    case "chance":
      return drawAndApplyCard(next, playerId, "chance");

    case "community_chest":
      return drawAndApplyCard(next, playerId, "community");

    case "go_to_jail":
      next = sendToJail(next, playerId);
      next.phase = "turn_end";
      return next;

    case "tax": {
      const amount = space.taxAmount ?? 0;
      next = chargePlayer(next, playerId, amount);
      next.phase = "turn_end";
      return next;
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
        return next;
      }

      if (next.mortgaged[space.id]) {
        next.phase = "turn_end";
        return next;
      }

      const rent = computeRent(next, space.id, ownerId);
      next = transferCash(next, playerId, ownerId, rent);
      next.phase = "turn_end";
      return next;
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
