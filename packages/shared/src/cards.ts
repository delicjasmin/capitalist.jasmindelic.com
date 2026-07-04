export type CardEffect =
  | { type: "collect"; amount: number }
  | { type: "pay"; amount: number }
  | { type: "pay_per_building"; perHouse: number; perHotel: number }
  | { type: "collect_from_all"; amount: number }
  | { type: "pay_all"; amount: number }
  | { type: "advance_to"; spaceId: string; collectGo?: boolean }
  | { type: "advance_to_nearest"; kind: "railroad" | "utility"; rentMultiplier?: number }
  | { type: "go_back"; spaces: number }
  | { type: "go_to_jail" }
  | { type: "get_out_of_jail_free" };

export interface CardDefinition {
  id: string;
  text: string;
  effect: CardEffect;
}

export const CHANCE_CARDS: CardDefinition[] = [
  {
    id: "chance-1",
    text: "Advance to GO. Collect $200.",
    effect: { type: "advance_to", spaceId: "go", collectGo: true },
  },
  {
    id: "chance-2",
    text: "Advance to Illinois Avenue.",
    effect: { type: "advance_to", spaceId: "illinois-avenue" },
  },
  {
    id: "chance-3",
    text: "Advance to St. Charles Place.",
    effect: { type: "advance_to", spaceId: "st-charles-place" },
  },
  {
    id: "chance-4",
    text: "Advance to nearest Railroad. Pay owner twice the rental.",
    effect: {
      type: "advance_to_nearest",
      kind: "railroad",
      rentMultiplier: 2,
    },
  },
  {
    id: "chance-5",
    text: "Advance to nearest Railroad. Pay owner twice the rental.",
    effect: {
      type: "advance_to_nearest",
      kind: "railroad",
      rentMultiplier: 2,
    },
  },
  {
    id: "chance-6",
    text: "Advance to nearest Utility. Pay owner 10× dice roll.",
    effect: {
      type: "advance_to_nearest",
      kind: "utility",
      rentMultiplier: 10,
    },
  },
  {
    id: "chance-7",
    text: "Bank pays you dividend of $50.",
    effect: { type: "collect", amount: 50 },
  },
  {
    id: "chance-8",
    text: "Get Out of Jail Free.",
    effect: { type: "get_out_of_jail_free" },
  },
  {
    id: "chance-9",
    text: "Go Back 3 Spaces.",
    effect: { type: "go_back", spaces: 3 },
  },
  {
    id: "chance-10",
    text: "Go to Jail. Go directly to Jail.",
    effect: { type: "go_to_jail" },
  },
  {
    id: "chance-11",
    text: "Make general repairs: $25 per house, $100 per hotel.",
    effect: { type: "pay_per_building", perHouse: 25, perHotel: 100 },
  },
  {
    id: "chance-12",
    text: "Speeding fine $15.",
    effect: { type: "pay", amount: 15 },
  },
  {
    id: "chance-13",
    text: "Take a trip to Reading Railroad.",
    effect: { type: "advance_to", spaceId: "reading-railroad" },
  },
  {
    id: "chance-14",
    text: "Your building loan matures. Collect $150.",
    effect: { type: "collect", amount: 150 },
  },
  {
    id: "chance-15",
    text: "Chairman of the Board: pay each player $50.",
    effect: { type: "pay_all", amount: 50 },
  },
  {
    id: "chance-16",
    text: "Building and loan matures. Collect $100.",
    effect: { type: "collect", amount: 100 },
  },
];

export const COMMUNITY_CHEST_CARDS: CardDefinition[] = [
  {
    id: "cc-1",
    text: "Advance to GO. Collect $200.",
    effect: { type: "advance_to", spaceId: "go", collectGo: true },
  },
  {
    id: "cc-2",
    text: "Bank error in your favor. Collect $200.",
    effect: { type: "collect", amount: 200 },
  },
  {
    id: "cc-3",
    text: "Doctor's fees. Pay $50.",
    effect: { type: "pay", amount: 50 },
  },
  {
    id: "cc-4",
    text: "From sale of stock you get $50.",
    effect: { type: "collect", amount: 50 },
  },
  {
    id: "cc-5",
    text: "Get Out of Jail Free.",
    effect: { type: "get_out_of_jail_free" },
  },
  {
    id: "cc-6",
    text: "Go to Jail. Go directly to Jail.",
    effect: { type: "go_to_jail" },
  },
  {
    id: "cc-7",
    text: "Grand Opera opening: collect $50 from every player.",
    effect: { type: "collect_from_all", amount: 50 },
  },
  {
    id: "cc-8",
    text: "Holiday fund matures. Receive $100.",
    effect: { type: "collect", amount: 100 },
  },
  {
    id: "cc-9",
    text: "Income tax refund. Collect $20.",
    effect: { type: "collect", amount: 20 },
  },
  {
    id: "cc-10",
    text: "It is your birthday. Collect $10 from every player.",
    effect: { type: "collect_from_all", amount: 10 },
  },
  {
    id: "cc-11",
    text: "Life insurance matures. Collect $100.",
    effect: { type: "collect", amount: 100 },
  },
  {
    id: "cc-12",
    text: "Hospital fees. Pay $100.",
    effect: { type: "pay", amount: 100 },
  },
  {
    id: "cc-13",
    text: "School fees. Pay $50.",
    effect: { type: "pay", amount: 50 },
  },
  {
    id: "cc-14",
    text: "Receive $25 consultancy fee.",
    effect: { type: "collect", amount: 25 },
  },
  {
    id: "cc-15",
    text: "Street repairs: $40 per house, $115 per hotel.",
    effect: { type: "pay_per_building", perHouse: 40, perHotel: 115 },
  },
  {
    id: "cc-16",
    text: "You have won second prize in a beauty contest. Collect $10.",
    effect: { type: "collect", amount: 10 },
  },
];

export function createShuffledDeck(size: number): number[] {
  const deck = Array.from({ length: size }, (_, index) => index);

  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j]!, deck[i]!];
  }

  return deck;
}
