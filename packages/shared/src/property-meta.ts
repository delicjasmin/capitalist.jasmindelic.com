export const HOUSE_SUPPLY = 32;
export const HOTEL_SUPPLY = 12;
export const JAIL_FINE = 50;
export const UNMORTGAGE_INTEREST = 0.1;

export function mortgageValue(price: number): number {
  return Math.floor(price / 2);
}

export function unmortgageCost(price: number): number {
  return Math.ceil(mortgageValue(price) * (1 + UNMORTGAGE_INTEREST));
}

export function mortgageAssumeInterest(price: number): number {
  return Math.ceil(mortgageValue(price) * UNMORTGAGE_INTEREST);
}

export interface PropertyMeta {
  houseCost: number;
  /** [base, 1 house, 2, 3, 4, hotel] */
  rents: [number, number, number, number, number, number];
}

const PROPERTY_META: Record<string, PropertyMeta> = {
  "scrap-yard": {
    houseCost: 50,
    rents: [2, 10, 30, 90, 160, 250],
  },
  "rustbelt-foundry": {
    houseCost: 50,
    rents: [4, 20, 60, 180, 320, 450],
  },
  "corner-bodega": {
    houseCost: 50,
    rents: [6, 30, 90, 270, 400, 550],
  },
  "laundromat-row": {
    houseCost: 50,
    rents: [6, 30, 90, 270, 400, 550],
  },
  "pawn-shop-plaza": {
    houseCost: 50,
    rents: [8, 40, 100, 300, 450, 600],
  },
  "indie-print-shop": {
    houseCost: 100,
    rents: [10, 50, 150, 450, 625, 750],
  },
  "vinyl-vintage": {
    houseCost: 100,
    rents: [10, 50, 150, 450, 625, 750],
  },
  "open-mic-cafe": {
    houseCost: 100,
    rents: [12, 60, 180, 500, 700, 900],
  },
  "big-box-outlet": {
    houseCost: 100,
    rents: [14, 70, 200, 550, 750, 950],
  },
  "mall-of-commerce": {
    houseCost: 100,
    rents: [14, 70, 200, 550, 750, 950],
  },
  "discount-depot": {
    houseCost: 100,
    rents: [16, 80, 220, 600, 800, 1000],
  },
  "ledger-co-accounting": {
    houseCost: 150,
    rents: [18, 90, 250, 700, 875, 1050],
  },
  "sterling-law-group": {
    houseCost: 150,
    rents: [18, 90, 250, 700, 875, 1050],
  },
  "ironclad-insurance": {
    houseCost: 150,
    rents: [20, 100, 300, 750, 925, 1100],
  },
  "derrick-oil": {
    houseCost: 150,
    rents: [22, 110, 330, 800, 975, 1150],
  },
  "coalstack-energy": {
    houseCost: 150,
    rents: [22, 110, 330, 800, 975, 1150],
  },
  "solaris-power-plant": {
    houseCost: 150,
    rents: [24, 120, 360, 850, 1025, 1200],
  },
  "byteworks-labs": {
    houseCost: 200,
    rents: [26, 130, 390, 900, 1100, 1275],
  },
  "quantum-dynamics": {
    houseCost: 200,
    rents: [26, 130, 390, 900, 1100, 1275],
  },
  "neuralnet-tower": {
    houseCost: 200,
    rents: [28, 150, 450, 1000, 1200, 1400],
  },
  "zenith-tower": {
    houseCost: 200,
    rents: [35, 175, 500, 1100, 1300, 1500],
  },
  "the-summit": {
    houseCost: 200,
    rents: [50, 200, 600, 1400, 1700, 2000],
  },
};

export function getPropertyMeta(spaceId: string): PropertyMeta | undefined {
  return PROPERTY_META[spaceId];
}

export function railroadRent(ownedCount: number): number {
  if (ownedCount < 1) {
    return 0;
  }

  return 25 * 2 ** (ownedCount - 1);
}
