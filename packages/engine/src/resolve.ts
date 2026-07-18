import { getSpace, isPurchasable } from "@repo/shared";
import type { GameState } from "@repo/types";
import { drawAndApplyCard } from "./cards";
import { finalizeTurnPhase, tryChargeDebt } from "./debt";
import { resolveVaultLanding } from "./vault";
import { beginGoRace } from "./go-race";
import { isInJail, sendToJail } from "./jail";
import { computeRent } from "./rent";
import { beginSalaryNegotiation } from "./salary";
import { cloneState } from "./state";

interface ResolveOptions {
  rentMultiplier?: number;
  nowMs?: number;
  salaryNegotiation?: boolean;
}

function tryPayRent(
  state: GameState,
  playerId: string,
  spaceId: string,
  ownerId: string,
  rentMultiplier = 1,
): GameState {
  const rent = computeRent(state, spaceId, ownerId) * rentMultiplier;

  return tryChargeDebt(state, playerId, rent, "rent", ownerId, null, spaceId);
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

  switch (space.kind) {
    case "payday":
      return beginGoRace(next, playerId, options.nowMs ?? Date.now());

    case "audit_office":
      if (options.salaryNegotiation && !isInJail(next, playerId)) {
        return beginSalaryNegotiation(next, playerId);
      }
      next.phase = "turn_end";
      return finalizeTurnPhase(next);

    case "vault": {
      next = resolveVaultLanding(next, playerId);
      next.phase = "turn_end";
      return finalizeTurnPhase(next);
    }

    case "wildcard":
      return drawAndApplyCard(next, playerId, "wildcard");

    case "bailout_fund":
      return drawAndApplyCard(next, playerId, "bailout_fund");

    case "go_to_audit":
      next = sendToJail(next, playerId);
      next.phase = "turn_end";
      return finalizeTurnPhase(next);

    case "tax": {
      const amount = space.taxAmount ?? 0;
      next = tryChargeDebt(next, playerId, amount, "tax", null);
      if (next.phase !== "debt_decision") {
        next.phase = "turn_end";
        return finalizeTurnPhase(next);
      }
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

export function canBuyPendingSpace(
  state: GameState,
  playerId: string,
): boolean {
  if (state.phase !== "buy_decision" || !state.pendingSpaceId) {
    return false;
  }

  if (isInJail(state, playerId)) {
    return false;
  }

  const space = getSpace(
    state.players.find((player) => player.playerId === playerId)?.position ??
      -1,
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

export { payPendingDebt, getDebtActor, hasPendingDebt } from "./debt";
export { finalizeTurnPhase, maybeGrantExtraRoll } from "./debt";
