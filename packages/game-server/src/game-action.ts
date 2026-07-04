import type { GameAction, GameState } from "@repo/types";
import { normalizeGameState } from "@repo/engine";
import { z } from "zod";

export const gameActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("roll_dice") }),
  z.object({ type: z.literal("buy_property") }),
  z.object({ type: z.literal("pass_property") }),
  z.object({ type: z.literal("end_turn") }),
]) satisfies z.ZodType<GameAction>;

export function parseGameState(state: unknown): GameState {
  if (!state || typeof state !== "object") {
    throw new Error("Game state is missing");
  }

  return normalizeGameState(state as GameState);
}
