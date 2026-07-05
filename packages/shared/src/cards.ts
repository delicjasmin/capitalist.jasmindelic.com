export type CardEffect =
  | { type: "collect"; amount: number }
  | { type: "pay"; amount: number }
  | { type: "pay_per_building"; perHouse: number; perHotel: number }
  | { type: "collect_from_all"; amount: number }
  | { type: "pay_all"; amount: number }
  | { type: "advance_to"; spaceId: string; collectGo?: boolean }
  | { type: "advance_to_nearest"; kind: "railroad" | "utility"; rentMultiplier?: number }
  | { type: "go_back"; spaces: number }
  | { type: "go_to_audit" }
  | { type: "get_out_of_audit_free" };

export interface CardDefinition {
  id: string;
  text: string;
  effect: CardEffect;
}

export const WILDCARD_CARDS: CardDefinition[] = [
  {
    id: "wildcard-1",
    text: "Corporate retreat's over. Advance to PAYDAY and collect $200.",
    effect: { type: "advance_to", spaceId: "payday", collectGo: true },
  },
  {
    id: "wildcard-2",
    text: "Your policy is up for renewal. Advance to Ironclad Insurance.",
    effect: { type: "advance_to", spaceId: "ironclad-insurance" },
  },
  {
    id: "wildcard-3",
    text: "A print deal falls through. Advance to Indie Print Shop.",
    effect: { type: "advance_to", spaceId: "indie-print-shop" },
  },
  {
    id: "wildcard-4",
    text: "Missed your flight — advance to the nearest freight line. Pay the owner double rent.",
    effect: {
      type: "advance_to_nearest",
      kind: "railroad",
      rentMultiplier: 2,
    },
  },
  {
    id: "wildcard-5",
    text: "Cargo delay — advance to the nearest freight line. Pay the owner double rent.",
    effect: {
      type: "advance_to_nearest",
      kind: "railroad",
      rentMultiplier: 2,
    },
  },
  {
    id: "wildcard-6",
    text: "Power outage — advance to the nearest utility. Pay the owner 10x your dice roll.",
    effect: {
      type: "advance_to_nearest",
      kind: "utility",
      rentMultiplier: 10,
    },
  },
  {
    id: "wildcard-7",
    text: "The board declares a surprise dividend. Collect $50.",
    effect: { type: "collect", amount: 50 },
  },
  {
    id: "wildcard-8",
    text: "Your lawyer pulls some strings. Get out of the Audit Office free — keep this card until needed.",
    effect: { type: "get_out_of_audit_free" },
  },
  {
    id: "wildcard-9",
    text: "Recall notice. Go back 3 spaces.",
    effect: { type: "go_back", spaces: 3 },
  },
  {
    id: "wildcard-10",
    text: "The IRS flags your return. Go directly to the Audit Office.",
    effect: { type: "go_to_audit" },
  },
  {
    id: "wildcard-11",
    text: "Building code violation: pay $25 per shop and $100 per tower you own.",
    effect: { type: "pay_per_building", perHouse: 25, perHotel: 100 },
  },
  {
    id: "wildcard-12",
    text: "Speeding through the loading dock. Pay a $15 fine.",
    effect: { type: "pay", amount: 15 },
  },
  {
    id: "wildcard-13",
    text: "Time to expand logistics. Advance to Ironclad Freight Co.",
    effect: { type: "advance_to", spaceId: "ironclad-freight" },
  },
  {
    id: "wildcard-14",
    text: "Your investment matures. Collect $150.",
    effect: { type: "collect", amount: 150 },
  },
  {
    id: "wildcard-15",
    text: "You're elected Chair of the Board. Pay each player $50.",
    effect: { type: "pay_all", amount: 50 },
  },
  {
    id: "wildcard-16",
    text: "An old loan finally pays off. Collect $100.",
    effect: { type: "collect", amount: 100 },
  },
];

export const BAILOUT_FUND_CARDS: CardDefinition[] = [
  {
    id: "bailout-1",
    text: "Fresh funding round. Advance to PAYDAY and collect $200.",
    effect: { type: "advance_to", spaceId: "payday", collectGo: true },
  },
  {
    id: "bailout-2",
    text: "Accounting error works in your favor. Collect $200.",
    effect: { type: "collect", amount: 200 },
  },
  {
    id: "bailout-3",
    text: "Medical bills from the company retreat. Pay $50.",
    effect: { type: "pay", amount: 50 },
  },
  {
    id: "bailout-4",
    text: "You cash out some stock options. Collect $50.",
    effect: { type: "collect", amount: 50 },
  },
  {
    id: "bailout-5",
    text: "A friendly regulator clears your name. Get out of the Audit Office free — keep this card until needed.",
    effect: { type: "get_out_of_audit_free" },
  },
  {
    id: "bailout-6",
    text: "The books don't add up. Go directly to the Audit Office.",
    effect: { type: "go_to_audit" },
  },
  {
    id: "bailout-7",
    text: "Your product launch is a hit — collect $50 from every player.",
    effect: { type: "collect_from_all", amount: 50 },
  },
  {
    id: "bailout-8",
    text: "Your retirement fund matures. Collect $100.",
    effect: { type: "collect", amount: 100 },
  },
  {
    id: "bailout-9",
    text: "Tax refund comes through. Collect $20.",
    effect: { type: "collect", amount: 20 },
  },
  {
    id: "bailout-10",
    text: "It's your work anniversary — collect $10 from every player.",
    effect: { type: "collect_from_all", amount: 10 },
  },
  {
    id: "bailout-11",
    text: "Your life insurance policy matures. Collect $100.",
    effect: { type: "collect", amount: 100 },
  },
  {
    id: "bailout-12",
    text: "Hospital bills. Pay $100.",
    effect: { type: "pay", amount: 100 },
  },
  {
    id: "bailout-13",
    text: "Continuing education fees. Pay $50.",
    effect: { type: "pay", amount: 50 },
  },
  {
    id: "bailout-14",
    text: "A consulting gig pays out. Collect $25.",
    effect: { type: "collect", amount: 25 },
  },
  {
    id: "bailout-15",
    text: "City inspection: pay $40 per shop and $115 per tower you own.",
    effect: { type: "pay_per_building", perHouse: 40, perHotel: 115 },
  },
  {
    id: "bailout-16",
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
