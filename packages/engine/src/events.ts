import type {
  GameEvent,
  GameEventType,
  GameState,
  GoRaceBet,
  RaceColor,
} from "@repo/types";
import { cloneState } from "./state";

interface EmitGameEventOptions {
  playerId?: string;
  amount?: number;
  caught?: boolean;
  winnerColor?: RaceColor;
  raceBets?: Record<string, GoRaceBet | "passed">;
}

export function emitGameEvent(
  state: GameState,
  type: GameEventType,
  options: EmitGameEventOptions = {},
): GameState {
  const next = cloneState(state);
  const seq = (next.eventSeq ?? 0) + 1;

  const event: GameEvent = {
    seq,
    type,
    ...(options.playerId !== undefined ? { playerId: options.playerId } : {}),
    ...(options.amount !== undefined ? { amount: options.amount } : {}),
    ...(options.caught !== undefined ? { caught: options.caught } : {}),
    ...(options.winnerColor !== undefined
      ? { winnerColor: options.winnerColor }
      : {}),
    ...(options.raceBets !== undefined ? { raceBets: options.raceBets } : {}),
  };

  next.eventSeq = seq;
  next.lastEvent = event;
  return next;
}
