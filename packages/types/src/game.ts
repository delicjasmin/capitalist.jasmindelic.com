export type SpaceKind =
  | "property"
  | "railroad"
  | "utility"
  | "tax"
  | "go"
  | "free_parking"
  | "go_to_jail"
  | "jail"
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

export type TurnPhase = "roll" | "buy_decision" | "turn_end" | "finished";

export interface GameState {
  players: PlayerState[];
  ownership: Record<string, string>;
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
  | { type: "end_turn" };

export type ActionResult =
  | { ok: true; state: GameState }
  | { ok: false; reason: string };
