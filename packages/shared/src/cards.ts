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

/**
 * "Wildcard" deck — original flavor text; effects/amounts/targets match the
 * game's economy exactly, only the wording is new.
 */
export const CHANCE_CARDS: CardDefinition[] = [
  {
    id: "chance-1",
    text: "Corporate retreat's over. Advance to PAYDAY and collect $200.",
    effect: { type: "advance_to", spaceId: "go", collectGo: true },
  },
  {
    id: "chance-2",
    text: "Your policy is up for renewal. Advance to Ironclad Insurance.",
    effect: { type: "advance_to", spaceId: "illinois-avenue" },
  },
  {
    id: "chance-3",
    text: "A print deal falls through. Advance to Indie Print Shop.",
    effect: { type: "advance_to", spaceId: "st-charles-place" },
  },
  {
    id: "chance-4",
    text: "Missed your flight — advance to the nearest freight line. Pay the owner double rent.",
    effect: {
      type: "advance_to_nearest",
      kind: "railroad",
      rentMultiplier: 2,
    },
  },
  {
    id: "chance-5",
    text: "Cargo delay — advance to the nearest freight line. Pay the owner double rent.",
    effect: {
      type: "advance_to_nearest",
      kind: "railroad",
      rentMultiplier: 2,
    },
  },
  {
    id: "chance-6",
    text: "Power outage — advance to the nearest utility. Pay the owner 10x your dice roll.",
    effect: {
      type: "advance_to_nearest",
      kind: "utility",
      rentMultiplier: 10,
    },
  },
  {
    id: "chance-7",
    text: "The board declares a surprise dividend. Collect $50.",
    effect: { type: "collect", amount: 50 },
  },
  {
    id: "chance-8",
    text: "Your lawyer pulls some strings. Get out of the Audit Office free — keep this card until needed.",
    effect: { type: "get_out_of_jail_free" },
  },
  {
    id: "chance-9",
    text: "Recall notice. Go back 3 spaces.",
    effect: { type: "go_back", spaces: 3 },
  },
  {
    id: "chance-10",
    text: "The IRS flags your return. Go directly to the Audit Office.",
    effect: { type: "go_to_jail" },
  },
  {
    id: "chance-11",
    text: "Building code violation: pay $25 per shop and $100 per tower you own.",
    effect: { type: "pay_per_building", perHouse: 25, perHotel: 100 },
  },
  {
    id: "chance-12",
    text: "Speeding through the loading dock. Pay a $15 fine.",
    effect: { type: "pay", amount: 15 },
  },
  {
    id: "chance-13",
    text: "Time to expand logistics. Advance to Ironclad Freight Co.",
    effect: { type: "advance_to", spaceId: "reading-railroad" },
  },
  {
    id: "chance-14",
    text: "Your investment matures. Collect $150.",
    effect: { type: "collect", amount: 150 },
  },
  {
    id: "chance-15",
    text: "You're elected Chair of the Board. Pay each player $50.",
    effect: { type: "pay_all", amount: 50 },
  },
  {
    id: "chance-16",
    text: "An old loan finally pays off. Collect $100.",
    effect: { type: "collect", amount: 100 },
  },
];

/**
 * "Bailout Fund" deck — original flavor text; effects/amounts/targets match
 * the game's economy exactly, only the wording is new.
 */
export const COMMUNITY_CHEST_CARDS: CardDefinition[] = [
  {
    id: "cc-1",
    text: "Fresh funding round. Advance to PAYDAY and collect $200.",
    effect: { type: "advance_to", spaceId: "go", collectGo: true },
  },
  {
    id: "cc-2",
    text: "Accounting error works in your favor. Collect $200.",
    effect: { type: "collect", amount: 200 },
  },
  {
    id: "cc-3",
    text: "Medical bills from the company retreat. Pay $50.",
    effect: { type: "pay", amount: 50 },
  },
  {
    id: "cc-4",
    text: "You cash out some stock options. Collect $50.",
    effect: { type: "collect", amount: 50 },
  },
  {
    id: "cc-5",
    text: "A friendly regulator clears your name. Get out of the Audit Office free — keep this card until needed.",
    effect: { type: "get_out_of_jail_free" },
  },
  {
    id: "cc-6",
    text: "The books don't add up. Go directly to the Audit Office.",
    effect: { type: "go_to_jail" },
  },
  {
    id: "cc-7",
    text: "Your product launch is a hit — collect $50 from every player.",
    effect: { type: "collect_from_all", amount: 50 },
  },
  {
    id: "cc-8",
    text: "Your retirement fund matures. Collect $100.",
    effect: { type: "collect", amount: 100 },
  },
  {
    id: "cc-9",
    text: "Tax refund comes through. Collect $20.",
    effect: { type: "collect", amount: 20 },
  },
  {
    id: "cc-10",
    text: "It's your work anniversary — collect $10 from every player.",
    effect: { type: "collect_from_all", amount: 10 },
  },
  {
    id: "cc-11",
    text: "Your life insurance policy matures. Collect $100.",
    effect: { type: "collect", amount: 100 },
  },
  {
    id: "cc-12",
    text: "Hospital bills. Pay $100.",
    effect: { type: "pay", amount: 100 },
  },
  {
    id: "cc-13",
    text: "Continuing education fees. Pay $50.",
    effect: { type: "pay", amount: 50 },
  },
  {
    id: "cc-14",
    text: "A consulting gig pays out. Collect $25.",
    effect: { type: "collect", amount: 25 },
  },
  {
    id: "cc-15",
    text: "City inspection: pay $40 per shop and $115 per tower you own.",
    effect: { type: "pay_per_building", perHouse: 40, perHotel: 115 },
  },
  {
    id: "cc-16",
    text: "You place second in the company pitch contest. Collect $10.",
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
