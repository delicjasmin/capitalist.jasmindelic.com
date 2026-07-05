import type { GameEvent, GameEventType, GameState, RaceColor } from "@repo/types";
import { cloneState } from "./state";

interface EmitGameEventOptions {
  playerId?: string;
  amount?: number;
  winnerColor?: RaceColor;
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
    ...(options.winnerColor !== undefined
      ? { winnerColor: options.winnerColor }
      : {}),
  };

  next.eventSeq = seq;
  next.lastEvent = event;
  return next;
}
