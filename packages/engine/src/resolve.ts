import { getSpace, isPurchasable } from "@repo/shared";
import type { GameState } from "@repo/types";
import { cloneState } from "./state";
import { sendPlayerToJail } from "./movement";
import { chargePlayer, computeRent, transferCash } from "./rent";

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
    case "no_op":
      next.phase = "turn_end";
      return next;

    case "go_to_jail":
      next = sendPlayerToJail(next, playerId);
      next.pendingSpaceId = getSpace(next.players.find((entry) => entry.playerId === playerId)?.position ?? 0).id;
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
