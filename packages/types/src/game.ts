export type SpaceKind =
  | "property"
  | "railroad"
  | "utility"
  | "tax"
  | "payday"
  | "vault"
  | "go_to_audit"
  | "audit_office"
  | "wildcard"
  | "bailout_fund"
  | "no_op";

export type PropertyGroup =
  | "brown"
  | "light_blue"
  | "pink"
  | "orange"
  | "red"
  | "yellow"
  | "green"
  | "dark_blue"
  | "railroad"
  | "utility";

export const COLOR_GROUP_ORDER = [
  "brown",
  "light_blue",
  "pink",
  "orange",
  "red",
  "yellow",
  "green",
  "dark_blue",
  "railroad",
  "utility",
] as const satisfies readonly PropertyGroup[];

export type BuildingLevel = 0 | 1 | 2 | 3 | 4 | 5;

/** [base, 1 house, 2 houses, 3 houses, 4 houses, hotel] */
export type PropertyRents = readonly [
  number,
  number,
  number,
  number,
  number,
  number,
];

export interface SpaceDefinition {
  id: string;
  index: number;
  name: string;
  kind: SpaceKind;
  price: number | null;
  rents: PropertyRents | null;
  group: PropertyGroup | null;
  taxAmount: number | null;
}

export type PurchasableSpace = Omit<
  SpaceDefinition,
  "kind" | "price" | "group"
> & {
  kind: "property" | "railroad" | "utility";
  price: number;
  group: PropertyGroup;
};

export interface PlayerState {
  playerId: string;
  seat: number;
  position: number;
  cash: number;
  bankrupt: boolean;
  salaryRaisePercent: number;
}

export type TurnPhase =
  | "roll"
  | "jail_decision"
  | "buy_decision"
  | "auction"
  | "card_decision"
  | "debt_decision"
  | "tax_decision"
  | "salary_negotiation"
  | "go_race_betting"
  | "go_race"
  | "turn_end"
  | "finished";

export interface TaxBribeState {
  playerId: string;
  spaceId: string;
  taxAmount: number;
  caught: boolean | null;
}

export interface SalaryNegotiationState {
  playerId: string;
  selectedRaisePercent: number | null;
  dice: [number, number] | null;
  success: boolean | null;
}

export type DebtReason = "rent" | "tax" | "card" | "jail" | "player_payment";

export interface PendingDebt {
  debtorId: string;
  creditorId: string | null;
  amount: number;
  reason: DebtReason;
  spaceId?: string;
}

export const CARD_DECKS = ["wildcard", "bailout_fund"] as const;
export type CardDeck = (typeof CARD_DECKS)[number];

export interface AuditReleaseFlags {
  wildcard: boolean;
  bailout_fund: boolean;
}

export interface AuditReleaseHolder {
  wildcard: string | null;
  bailout_fund: string | null;
}

export interface TradeOffer {
  fromPlayerId: string;
  toPlayerId: string;
  fromCash: number;
  toCash: number;
  fromProperties: string[];
  toProperties: string[];
  fromAuditRelease: AuditReleaseFlags;
  toAuditRelease: AuditReleaseFlags;
}

/** Active player is composing a trade (before propose). */
export interface TradeDraft {
  fromPlayerId: string;
  toPlayerId: string;
  isCounter: boolean;
  /** Rejected offer restored so the proposer can tweak and resend. */
  prefilled?: Omit<TradeOffer, "fromPlayerId">;
}

export interface ResolvedCard {
  deck: CardDeck;
  cardId: string;
  text: string;
  playerId?: string;
}

export interface JailState {
  turns: number;
}

export interface AuctionState {
  spaceId: string;
  highBid: number;
  highBidderId: string | null;
  passedPlayerIds: string[];
  disqualifiedBidderIds: string[];
  activeBidderId: string;
  initiatorId: string;
}

export type RaceColor = "red" | "blue" | "green";

export type GameEventType =
  "vault_robbery" | "go_race_started" | "go_race_finished" | "tax_bribe";

export interface GameEvent {
  seq: number;
  type: GameEventType;
  playerId?: string;
  amount?: number;
  caught?: boolean;
  winnerColor?: RaceColor;
  raceBets?: Record<string, GoRaceBet | "passed">;
}

export interface GoRaceBet {
  color: RaceColor;
  amount: number;
}

export interface GoRaceState {
  landingPlayerId: string;
  stage: "betting" | "racing" | "result";
  bets: Record<string, GoRaceBet | "passed">;
  winnerColor: RaceColor | null;
  bettingDeadlineMs: number;
  raceStartedAtMs: number | null;
}

export type FinishReason = "last_standing" | "give_up";

export interface GameState {
  players: PlayerState[];
  ownership: Record<string, string>;
  buildings: Record<string, BuildingLevel>;
  mortgaged: Record<string, boolean>;
  houseSupply: number;
  hotelSupply: number;
  auditReleaseHolder: AuditReleaseHolder;
  jail: Record<string, JailState>;
  wildcardDeck: number[];
  bailoutFundDeck: number[];
  pendingCard: ResolvedCard | null;
  pendingTrade: TradeOffer | null;
  tradeDraft: TradeDraft | null;
  pendingDebtQueue: PendingDebt[];
  resumePhase: TurnPhase | null;
  auction: AuctionState | null;
  vaultPot: number;
  goRace: GoRaceState | null;
  salaryNegotiation: SalaryNegotiationState | null;
  taxBribe: TaxBribeState | null;
  pendingTaxJail: string | null;
  loans: Record<string, number>;
  eventSeq: number;
  lastEvent: GameEvent | null;
  consecutiveDoubles: number;
  currentTurnIndex: number;
  phase: TurnPhase;
  lastDiceRoll: [number, number] | null;
  pendingSpaceId: string | null;
  turnNumber: number;
  winnerId: string | null;
  finishReason: FinishReason | null;
  lastActionType: GameAction["type"] | null;
}

export type GameAction =
  | { type: "roll_dice" }
  | { type: "buy_property" }
  | { type: "pass_property" }
  | { type: "start_auction" }
  | { type: "auction_bid"; amount: number }
  | { type: "auction_pass" }
  | { type: "pay_debt" }
  | { type: "pay_tax" }
  | { type: "attempt_tax_bribe" }
  | { type: "end_turn" }
  | { type: "acknowledge_card" }
  | { type: "pay_jail_fine" }
  | { type: "use_audit_card"; deck: CardDeck }
  | { type: "build_house"; spaceId: string }
  | { type: "sell_house"; spaceId: string }
  | { type: "mortgage_property"; spaceId: string }
  | { type: "unmortgage_property"; spaceId: string }
  | { type: "borrow_loan"; amount: number }
  | { type: "repay_loan"; amount: number }
  | {
      type: "propose_trade";
      toPlayerId: string;
      offerCash: number;
      requestCash: number;
      offerProperties: string[];
      requestProperties: string[];
      offerAuditRelease: AuditReleaseFlags;
      requestAuditRelease: AuditReleaseFlags;
    }
  | { type: "draft_trade"; toPlayerId: string }
  | { type: "accept_trade" }
  | { type: "reject_trade" }
  | { type: "counter_offer" }
  | { type: "cancel_trade" }
  | { type: "place_race_bet"; color: RaceColor; amount: number }
  | { type: "pass_race_bet" }
  | { type: "advance_go_race" }
  | { type: "finish_go_race" }
  | { type: "select_salary_offer"; raisePercent: number }
  | { type: "roll_salary_negotiation" }
  | { type: "acknowledge_salary_negotiation" }
  | { type: "debug_land_on"; spaceIndex: number }
  | { type: "debug_roll_dice"; die1: number; die2: number };

export type ActionResult =
  { ok: true; state: GameState } | { ok: false; reason: string };
