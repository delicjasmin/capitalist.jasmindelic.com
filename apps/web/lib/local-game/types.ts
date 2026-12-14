import type { GameState } from "@repo/types";

export const LOCAL_MATCH_SCHEMA_VERSION = 1;

export type LocalSeatKind = "human" | "bot";

export interface LocalSeat {
  playerId: string;
  kind: LocalSeatKind;
  name: string;
  seat: number;
}

export type LocalMatchStatus = "WAITING" | "IN_PROGRESS" | "FINISHED";

export interface LocalMatchSnapshot {
  version: number;
  matchId: string;
  status: LocalMatchStatus;
  hostPlayerId: string;
  seats: LocalSeat[];
  state: GameState | null;
  updatedAt: number;
}

export function seatKindById(
  seats: LocalSeat[],
): Record<string, LocalSeatKind> {
  return Object.fromEntries(seats.map((seat) => [seat.playerId, seat.kind]));
}
