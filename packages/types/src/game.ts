export type SpaceKind =
  | "property"
  | "railroad"
  | "utility"
  | "tax"
  | "go"
  | "free_parking"
  | "go_to_jail"
  | "jail"
  | "chance"
  | "community_chest"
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

export type BuildingLevel = 0 | 1 | 2 | 3 | 4 | 5;

export interface SpaceDefinition {
  id: string;
  index: number;
  name: string;
  kind: SpaceKind;
  price: number | null;
  baseRent: number | null;
  group: PropertyGroup | null;
  taxAmount: number | null;
}

export interface PlayerState {
  playerId: string;
  seat: number;
  position: number;
  cash: number;
  bankrupt: boolean;
}

export type TurnPhase =
  | "roll"
  | "jail_decision"
  | "buy_decision"
  | "auction"
  | "card_decision"
  | "debt_decision"
  | "go_race_betting"
  | "go_race"
  | "turn_end"
  | "finished";

export type DebtReason = "rent" | "tax" | "card" | "jail" | "player_payment";

export interface PendingDebt {
  debtorId: string;
  creditorId: string | null;
  amount: number;
  reason: DebtReason;
  spaceId?: string;
}

export interface JailCardInventory {
  chance: number[];
  community: number[];
}

export interface TradeOffer {
  fromPlayerId: string;
  toPlayerId: string;
  fromCash: number;
  toCash: number;
  fromProperties: string[];
  toProperties: string[];
  fromJailCards: { chance: number; community: number };
  toJailCards: { chance: number; community: number };
}

export interface ResolvedCard {
  deck: "chance" | "community";
  cardId: string;
  text: string;
  /** Player who drew the card; omitted in older saved games. */
  playerId?: string;
}

export interface JailState {
  turns: number;
}

/** @deprecated Use PendingDebt queue */
export interface PendingRent {
  spaceId: string;
  amount: number;
  ownerId: string;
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
  | "free_parking_robbery"
  | "go_race_started"
  | "go_race_finished";

export interface GameEvent {
  seq: number;
  type: GameEventType;
  playerId?: string;
  amount?: number;
  winnerColor?: RaceColor;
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

export interface GameState {
  players: PlayerState[];
  ownership: Record<string, string>;
  buildings: Record<string, BuildingLevel>;
  mortgaged: Record<string, boolean>;
  houseSupply: number;
  hotelSupply: number;
  jailCards: Record<string, { chance: number; community: number }>;
  jailCardInventory: Record<string, JailCardInventory>;
  jail: Record<string, JailState>;
  chanceDeck: number[];
  communityDeck: number[];
  pendingCard: ResolvedCard | null;
  pendingTrade: TradeOffer | null;
  pendingDebtQueue: PendingDebt[];
  /** Phase to resume after debt queue drains (e.g. card_decision) */
  resumePhase: TurnPhase | null;
  auction: AuctionState | null;
  freeParkingPot: number;
  goRace: GoRaceState | null;
  eventSeq: number;
  lastEvent: GameEvent | null;
  consecutiveDoubles: number;
  currentTurnIndex: number;
  phase: TurnPhase;
  lastDiceRoll: [number, number] | null;
  pendingSpaceId: string | null;
  turnNumber: number;
  winnerId: string | null;
}

export type GameAction =
  | { type: "roll_dice" }
  | { type: "buy_property" }
  | { type: "pass_property" }
  | { type: "start_auction" }
  | { type: "auction_bid"; amount: number }
  | { type: "auction_pass" }
  | { type: "pay_debt" }
  | { type: "pay_rent" }
  | { type: "end_turn" }
  | { type: "acknowledge_card" }
  | { type: "pay_jail_fine" }
  | { type: "use_jail_card"; deck: "chance" | "community" }
  | { type: "build_house"; spaceId: string }
  | { type: "sell_house"; spaceId: string }
  | { type: "mortgage_property"; spaceId: string }
  | { type: "unmortgage_property"; spaceId: string }
  | {
      type: "propose_trade";
      toPlayerId: string;
      offerCash: number;
      requestCash: number;
      offerProperties: string[];
      requestProperties: string[];
      offerJailCards?: { chance: number; community: number };
      requestJailCards?: { chance: number; community: number };
    }
  | { type: "accept_trade" }
  | { type: "reject_trade" }
  | { type: "cancel_trade" }
  | { type: "place_race_bet"; color: RaceColor; amount: number }
  | { type: "pass_race_bet" }
  | { type: "advance_go_race" }
  | { type: "finish_go_race" }
  | { type: "debug_land_on"; spaceIndex: number };

export type ActionResult =
  | { ok: true; state: GameState }
  | { ok: false; reason: string };

export const EMPTY_JAIL_CARD_COUNTS = { chance: 0, community: 0 } as const;
