import type { BuildingLevel, PropertyGroup } from "@repo/types";

export const HOUSE_SUPPLY = 32;
export const HOTEL_SUPPLY = 12;
export const JAIL_FINE = 50;
export const UNMORTGAGE_INTEREST = 0.1;

export interface PropertyMeta {
  houseCost: number;
  /** [base, 1 house, 2, 3, 4, hotel] */
  rents: [number, number, number, number, number, number];
}

export const GROUP_HOUSE_COST: Record<
  Exclude<PropertyGroup, "railroad" | "utility">,
  number
> = {
  brown: 50,
  light_blue: 50,
  pink: 100,
  orange: 100,
  red: 150,
  yellow: 150,
  green: 200,
  dark_blue: 200,
};

export const PROPERTY_META: Record<string, PropertyMeta> = {
  "mediterranean-avenue": {
    houseCost: 50,
    rents: [2, 10, 30, 90, 160, 250],
  },
  "baltic-avenue": {
    houseCost: 50,
    rents: [4, 20, 60, 180, 320, 450],
  },
  "oriental-avenue": {
    houseCost: 50,
    rents: [6, 30, 90, 270, 400, 550],
  },
  "vermont-avenue": {
    houseCost: 50,
    rents: [6, 30, 90, 270, 400, 550],
  },
  "connecticut-avenue": {
    houseCost: 50,
    rents: [8, 40, 100, 300, 450, 600],
  },
  "st-charles-place": {
    houseCost: 100,
    rents: [10, 50, 150, 450, 625, 750],
  },
  "states-avenue": {
    houseCost: 100,
    rents: [10, 50, 150, 450, 625, 750],
  },
  "virginia-avenue": {
    houseCost: 100,
    rents: [12, 60, 180, 500, 700, 900],
  },
  "st-james-place": {
    houseCost: 100,
    rents: [14, 70, 200, 550, 750, 950],
  },
  "tennessee-avenue": {
    houseCost: 100,
    rents: [14, 70, 200, 550, 750, 950],
  },
  "new-york-avenue": {
    houseCost: 100,
    rents: [16, 80, 220, 600, 800, 1000],
  },
  "kentucky-avenue": {
    houseCost: 150,
    rents: [18, 90, 250, 700, 875, 1050],
  },
  "indiana-avenue": {
    houseCost: 150,
    rents: [18, 90, 250, 700, 875, 1050],
  },
  "illinois-avenue": {
    houseCost: 150,
    rents: [20, 100, 300, 750, 925, 1100],
  },
  "atlantic-avenue": {
    houseCost: 150,
    rents: [22, 110, 330, 800, 975, 1150],
  },
  "ventnor-avenue": {
    houseCost: 150,
    rents: [22, 110, 330, 800, 975, 1150],
  },
  "marvin-gardens": {
    houseCost: 150,
    rents: [24, 120, 360, 850, 1025, 1200],
  },
  "pacific-avenue": {
    houseCost: 200,
    rents: [26, 130, 390, 900, 1100, 1275],
  },
  "north-carolina-avenue": {
    houseCost: 200,
    rents: [26, 130, 390, 900, 1100, 1275],
  },
  "pennsylvania-avenue": {
    houseCost: 200,
    rents: [28, 150, 450, 1000, 1200, 1400],
  },
  "park-place": {
    houseCost: 200,
    rents: [35, 175, 500, 1100, 1300, 1500],
  },
  boardwalk: {
    houseCost: 200,
    rents: [50, 200, 600, 1400, 1700, 2000],
  },
};

export function getPropertyMeta(spaceId: string): PropertyMeta | undefined {
  return PROPERTY_META[spaceId];
}

export function getBuildingLevel(
  buildings: Record<string, BuildingLevel>,
  spaceId: string,
): BuildingLevel {
  return buildings[spaceId] ?? 0;
}
