import { getRequiredActorIds } from "@repo/engine";
import type { GameState } from "@repo/types";
import type { LocalSeat, LocalSeatKind } from "./types";
import { seatKindById } from "./types";

export function getControlUserId(
  state: GameState | null,
  seats: LocalSeat[],
  hostPlayerId: string,
): string {
  if (!state) {
    return hostPlayerId;
  }

  const kinds = seatKindById(seats);
  const required = getRequiredActorIds(state);
  const humanRequired = required.find((id) => kinds[id] === "human");
  if (humanRequired) {
    return humanRequired;
  }

  const firstHuman = seats.find((seat) => seat.kind === "human");
  return firstHuman?.playerId ?? hostPlayerId;
}

export function nextBotActorId(
  state: GameState,
  kinds: Record<string, LocalSeatKind>,
): string | null {
  const required = getRequiredActorIds(state);
  return required.find((id) => kinds[id] === "bot") ?? null;
}
