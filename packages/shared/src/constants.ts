import type { PropertyRents, SpaceDefinition } from "@repo/types";

type BoardSpaceInput = Omit<SpaceDefinition, "rents"> & {
  rents?: PropertyRents | null;
};

export const STARTING_CASH = 1500;
export const GO_SALARY = 200;
export const BOARD_SIZE = 40;
export const AUDIT_OFFICE_INDEX = 10;
export const GO_TO_AUDIT_INDEX = 30;
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;
export const GAME_CODE_LENGTH = 6;

export const VAULT_ROBBERY_CHANCE = 0.2;
export const VAULT_ROBBERY_RATE = 0.1;

export const TAX_BRIBE_CATCH_CHANCE = 1 / 3;
const TAX_BRIBE_RATE = 0.5;

export const LOAN_CEILING = 500;
export const LOAN_LTV = 1;
const LOAN_INTEREST_RATE = 0.1;

export const AUCTION_MIN_INCREMENT = 5;
export function auctionMinBid(highBid: number): number {
  return highBid + AUCTION_MIN_INCREMENT;
}

export function taxBribeAmount(taxAmount: number): number {
  return Math.floor(taxAmount * TAX_BRIBE_RATE);
}

export function loanInterestDue(balance: number): number {
  if (balance <= 0) {
    return 0;
  }
  return Math.ceil(balance * LOAN_INTEREST_RATE);
}
export const GO_RACE_BETTING_MS = 15_000;
/** Time until cars reach the finish line (accelerating). */
export const GO_RACE_MOTION_MS = 3_000;
/** Hold after the leader finishes before the race resolves. */
const GO_RACE_FINISH_HOLD_MS = 2_000;
/** Total race stage length (motion + finish hold). */
export const GO_RACE_DURATION_MS = GO_RACE_MOTION_MS + GO_RACE_FINISH_HOLD_MS;
export const RACE_COLORS = ["red", "blue", "green"] as const;

const BOARD_SPACE_INPUTS: BoardSpaceInput[] = [
  {
    id: "payday",
    index: 0,
    name: "PAYDAY",
    kind: "payday",
    price: null,
    group: null,
    taxAmount: null,
  },
  {
    id: "scrap-yard",
    index: 1,
    name: "Scrap Yard",
    kind: "property",
    price: 60,
    group: "brown",
    taxAmount: null,
    rents: [2, 10, 30, 90, 160, 250],
  },
  {
    id: "bailout-fund-1",
    index: 2,
    name: "Bailout Fund",
    kind: "bailout_fund",
    price: null,
    group: null,
    taxAmount: null,
  },
  {
    id: "rustbelt-foundry",
    index: 3,
    name: "Rustbelt Foundry",
    kind: "property",
    price: 60,
    group: "brown",
    taxAmount: null,
    rents: [4, 20, 60, 180, 320, 450],
  },
  {
    id: "income-tax",
    index: 4,
    name: "Income Tax",
    kind: "tax",
    price: null,
    group: null,
    taxAmount: 200,
  },
  {
    id: "ironclad-freight",
    index: 5,
    name: "Ironclad Freight Co.",
    kind: "railroad",
    price: 200,
    group: "railroad",
    taxAmount: null,
  },
  {
    id: "corner-bodega",
    index: 6,
    name: "Corner Bodega",
    kind: "property",
    price: 100,
    group: "light_blue",
    taxAmount: null,
    rents: [6, 30, 90, 270, 400, 550],
  },
  {
    id: "wildcard-1",
    index: 7,
    name: "Wildcard",
    kind: "wildcard",
    price: null,
    group: null,
    taxAmount: null,
  },
  {
    id: "laundromat-row",
    index: 8,
    name: "Laundromat Row",
    kind: "property",
    price: 100,
    group: "light_blue",
    taxAmount: null,
    rents: [6, 30, 90, 270, 400, 550],
  },
  {
    id: "pawn-shop-plaza",
    index: 9,
    name: "Pawn Shop Plaza",
    kind: "property",
    price: 120,
    group: "light_blue",
    taxAmount: null,
    rents: [8, 40, 100, 300, 450, 600],
  },
  {
    id: "audit-office",
    index: 10,
    name: "The Audit Office",
    kind: "audit_office",
    price: null,
    group: null,
    taxAmount: null,
  },
  {
    id: "indie-print-shop",
    index: 11,
    name: "Indie Print Shop",
    kind: "property",
    price: 140,
    group: "pink",
    taxAmount: null,
    rents: [10, 50, 150, 450, 625, 750],
  },
  {
    id: "power-grid-utility",
    index: 12,
    name: "Power Grid Utility",
    kind: "utility",
    price: 150,
    group: "utility",
    taxAmount: null,
  },
  {
    id: "vinyl-vintage",
    index: 13,
    name: "Vinyl & Vintage",
    kind: "property",
    price: 140,
    group: "pink",
    taxAmount: null,
    rents: [10, 50, 150, 450, 625, 750],
  },
  {
    id: "open-mic-cafe",
    index: 14,
    name: "Open Mic Café",
    kind: "property",
    price: 160,
    group: "pink",
    taxAmount: null,
    rents: [12, 60, 180, 500, 700, 900],
  },
  {
    id: "continental-cargo",
    index: 15,
    name: "Continental Cargo Lines",
    kind: "railroad",
    price: 200,
    group: "railroad",
    taxAmount: null,
  },
  {
    id: "big-box-outlet",
    index: 16,
    name: "Big Box Outlet",
    kind: "property",
    price: 180,
    group: "orange",
    taxAmount: null,
    rents: [14, 70, 200, 550, 750, 950],
  },
  {
    id: "bailout-fund-2",
    index: 17,
    name: "Bailout Fund",
    kind: "bailout_fund",
    price: null,
    group: null,
    taxAmount: null,
  },
  {
    id: "mall-of-commerce",
    index: 18,
    name: "Mall of Commerce",
    kind: "property",
    price: 180,
    group: "orange",
    taxAmount: null,
    rents: [14, 70, 200, 550, 750, 950],
  },
  {
    id: "discount-depot",
    index: 19,
    name: "Discount Depot",
    kind: "property",
    price: 200,
    group: "orange",
    taxAmount: null,
    rents: [16, 80, 220, 600, 800, 1000],
  },
  {
    id: "the-vault",
    index: 20,
    name: "The Vault",
    kind: "vault",
    price: null,
    group: null,
    taxAmount: null,
  },
  {
    id: "ledger-co-accounting",
    index: 21,
    name: "Ledger & Co. Accounting",
    kind: "property",
    price: 220,
    group: "red",
    taxAmount: null,
    rents: [18, 90, 250, 700, 875, 1050],
  },
  {
    id: "wildcard-2",
    index: 22,
    name: "Wildcard",
    kind: "wildcard",
    price: null,
    group: null,
    taxAmount: null,
  },
  {
    id: "sterling-law-group",
    index: 23,
    name: "Sterling Law Group",
    kind: "property",
    price: 220,
    group: "red",
    taxAmount: null,
    rents: [18, 90, 250, 700, 875, 1050],
  },
  {
    id: "ironclad-insurance",
    index: 24,
    name: "Ironclad Insurance",
    kind: "property",
    price: 240,
    group: "red",
    taxAmount: null,
    rents: [20, 100, 300, 750, 925, 1100],
  },
  {
    id: "harborline-shipping",
    index: 25,
    name: "Harborline Shipping",
    kind: "railroad",
    price: 200,
    group: "railroad",
    taxAmount: null,
  },
  {
    id: "derrick-oil",
    index: 26,
    name: "Derrick Oil Co.",
    kind: "property",
    price: 260,
    group: "yellow",
    taxAmount: null,
    rents: [22, 110, 330, 800, 975, 1150],
  },
  {
    id: "coalstack-energy",
    index: 27,
    name: "Coalstack Energy",
    kind: "property",
    price: 260,
    group: "yellow",
    taxAmount: null,
    rents: [22, 110, 330, 800, 975, 1150],
  },
  {
    id: "aquaflow-water",
    index: 28,
    name: "AquaFlow Water Co.",
    kind: "utility",
    price: 150,
    group: "utility",
    taxAmount: null,
  },
  {
    id: "solaris-power-plant",
    index: 29,
    name: "Solaris Power Plant",
    kind: "property",
    price: 280,
    group: "yellow",
    taxAmount: null,
    rents: [24, 120, 360, 850, 1025, 1200],
  },
  {
    id: "audited",
    index: 30,
    name: "Go to Audit!",
    kind: "go_to_audit",
    price: null,
    group: null,
    taxAmount: null,
  },
  {
    id: "byteworks-labs",
    index: 31,
    name: "ByteWorks Labs",
    kind: "property",
    price: 300,
    group: "green",
    taxAmount: null,
    rents: [26, 130, 390, 900, 1100, 1275],
  },
  {
    id: "quantum-dynamics",
    index: 32,
    name: "Quantum Dynamics",
    kind: "property",
    price: 300,
    group: "green",
    taxAmount: null,
    rents: [26, 130, 390, 900, 1100, 1275],
  },
  {
    id: "bailout-fund-3",
    index: 33,
    name: "Bailout Fund",
    kind: "bailout_fund",
    price: null,
    group: null,
    taxAmount: null,
  },
  {
    id: "neuralnet-tower",
    index: 34,
    name: "NeuralNet Tower",
    kind: "property",
    price: 320,
    group: "green",
    taxAmount: null,
    rents: [28, 150, 450, 1000, 1200, 1400],
  },
  {
    id: "skyway-express",
    index: 35,
    name: "Skyway Express",
    kind: "railroad",
    price: 200,
    group: "railroad",
    taxAmount: null,
  },
  {
    id: "wildcard-3",
    index: 36,
    name: "Wildcard",
    kind: "wildcard",
    price: null,
    group: null,
    taxAmount: null,
  },
  {
    id: "zenith-tower",
    index: 37,
    name: "Zenith Tower",
    kind: "property",
    price: 350,
    group: "dark_blue",
    taxAmount: null,
    rents: [35, 175, 500, 1100, 1300, 1500],
  },
  {
    id: "yacht-tax",
    index: 38,
    name: "Yacht Tax",
    kind: "tax",
    price: null,
    group: null,
    taxAmount: 100,
  },
  {
    id: "the-summit",
    index: 39,
    name: "The Summit",
    kind: "property",
    price: 400,
    group: "dark_blue",
    taxAmount: null,
    rents: [50, 200, 600, 1400, 1700, 2000],
  },
];

export const BOARD_SPACES: SpaceDefinition[] = BOARD_SPACE_INPUTS.map(
  (space) => ({
    ...space,
    rents: space.rents ?? null,
  }),
);

export const BOARD_BY_ID: Readonly<Record<string, SpaceDefinition>> =
  Object.fromEntries(BOARD_SPACES.map((space) => [space.id, space]));
