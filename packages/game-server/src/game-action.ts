import type { GameAction, GameState } from "@repo/types";
import { normalizeGameState } from "@repo/engine";
import { z } from "zod";

const spaceIdSchema = z.string().min(1);

const jailCardCountsSchema = z.object({
  chance: z.number().int().min(0).max(4),
  community: z.number().int().min(0).max(4),
});

export const gameActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("roll_dice") }),
  z.object({ type: z.literal("buy_property") }),
  z.object({ type: z.literal("pass_property") }),
  z.object({ type: z.literal("start_auction") }),
  z.object({
    type: z.literal("auction_bid"),
    amount: z.number().int().min(1),
  }),
  z.object({ type: z.literal("auction_pass") }),
  z.object({ type: z.literal("pay_debt") }),
  z.object({ type: z.literal("pay_rent") }),
  z.object({ type: z.literal("end_turn") }),
  z.object({ type: z.literal("acknowledge_card") }),
  z.object({ type: z.literal("pay_jail_fine") }),
  z.object({
    type: z.literal("use_jail_card"),
    deck: z.enum(["chance", "community"]),
  }),
  z.object({ type: z.literal("build_house"), spaceId: spaceIdSchema }),
  z.object({ type: z.literal("sell_house"), spaceId: spaceIdSchema }),
  z.object({ type: z.literal("mortgage_property"), spaceId: spaceIdSchema }),
  z.object({ type: z.literal("unmortgage_property"), spaceId: spaceIdSchema }),
  z.object({
    type: z.literal("propose_trade"),
    toPlayerId: z.string().min(1),
    offerCash: z.number().int().min(0),
    requestCash: z.number().int().min(0),
    offerProperties: z.array(spaceIdSchema),
    requestProperties: z.array(spaceIdSchema),
    offerJailCards: jailCardCountsSchema.optional(),
    requestJailCards: jailCardCountsSchema.optional(),
  }),
  z.object({ type: z.literal("accept_trade") }),
  z.object({ type: z.literal("reject_trade") }),
  z.object({ type: z.literal("cancel_trade") }),
]) satisfies z.ZodType<GameAction>;

export function parseGameState(state: unknown): GameState {
  if (!state || typeof state !== "object") {
    throw new Error("Game state is missing");
  }

  return normalizeGameState(state as GameState);
}
