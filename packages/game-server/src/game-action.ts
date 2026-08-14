import type { GameAction, GameState } from "@repo/types";
import { normalizeGameState } from "@repo/engine/game-end";
import { resolveStaleGoRace } from "@repo/engine/go-race";
import { getSalaryOffer } from "@repo/shared";
import { z } from "zod";

const spaceIdSchema = z.string().min(1);

const auditCardCountsSchema = z.object({
  wildcard: z.number().int().min(0).max(4),
  bailout_fund: z.number().int().min(0).max(4),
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
  z.object({ type: z.literal("pay_tax") }),
  z.object({ type: z.literal("attempt_tax_bribe") }),
  z.object({ type: z.literal("end_turn") }),
  z.object({ type: z.literal("acknowledge_card") }),
  z.object({ type: z.literal("pay_jail_fine") }),
  z.object({
    type: z.literal("use_audit_card"),
    deck: z.enum(["wildcard", "bailout_fund"]),
  }),
  z.object({ type: z.literal("build_house"), spaceId: spaceIdSchema }),
  z.object({ type: z.literal("sell_house"), spaceId: spaceIdSchema }),
  z.object({ type: z.literal("mortgage_property"), spaceId: spaceIdSchema }),
  z.object({ type: z.literal("unmortgage_property"), spaceId: spaceIdSchema }),
  z.object({
    type: z.literal("borrow_loan"),
    amount: z.number().int().positive(),
  }),
  z.object({
    type: z.literal("repay_loan"),
    amount: z.number().int().positive(),
  }),
  z.object({
    type: z.literal("propose_trade"),
    toPlayerId: z.string().min(1),
    offerCash: z.number().int().min(0),
    requestCash: z.number().int().min(0),
    offerProperties: z.array(spaceIdSchema),
    requestProperties: z.array(spaceIdSchema),
    offerAuditCards: auditCardCountsSchema.optional(),
    requestAuditCards: auditCardCountsSchema.optional(),
  }),
  z.object({
    type: z.literal("draft_trade"),
    toPlayerId: z.string().min(1),
  }),
  z.object({ type: z.literal("accept_trade") }),
  z.object({ type: z.literal("reject_trade") }),
  z.object({ type: z.literal("counter_offer") }),
  z.object({ type: z.literal("cancel_trade") }),
  z.object({
    type: z.literal("place_race_bet"),
    color: z.enum(["red", "blue", "green"]),
    amount: z.number().int().min(1),
  }),
  z.object({ type: z.literal("pass_race_bet") }),
  z.object({ type: z.literal("advance_go_race") }),
  z.object({ type: z.literal("finish_go_race") }),
  z.object({
    type: z.literal("select_salary_offer"),
    raisePercent: z
      .number()
      .int()
      .refine((value) => getSalaryOffer(value) !== undefined, {
        message: "Unknown salary raise percent",
      }),
  }),
  z.object({ type: z.literal("roll_salary_negotiation") }),
  z.object({ type: z.literal("acknowledge_salary_negotiation") }),
  z.object({
    type: z.literal("debug_land_on"),
    spaceIndex: z.number().int().min(0).max(39),
  }),
  z.object({
    type: z.literal("debug_roll_dice"),
    die1: z.number().int().min(1).max(6),
    die2: z.number().int().min(1).max(6),
  }),
]) satisfies z.ZodType<GameAction>;

export function parseGameState(state: unknown): GameState {
  if (!state || typeof state !== "object") {
    throw new Error("Game state is missing");
  }

  return resolveStaleGoRace(normalizeGameState(state as GameState));
}
