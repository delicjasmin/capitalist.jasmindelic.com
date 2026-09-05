import type { PropertyGroup, PurchasableSpace } from "@repo/types";

type StreetGroupDefinition = {
  kind: "property";
  spaceIds: readonly string[];
  houseCost: number;
};

type NonStreetGroupDefinition = {
  kind: Exclude<PurchasableSpace["kind"], "property">;
  spaceIds: readonly string[];
};

export type PropertyGroupDefinition =
  | StreetGroupDefinition
  | NonStreetGroupDefinition;

export function isStreetGroup(group: PropertyGroup): boolean {
  return PROPERTY_GROUPS[group].kind === "property";
}

export const PROPERTY_GROUPS: Record<PropertyGroup, PropertyGroupDefinition> = {
  brown: {
    kind: "property",
    spaceIds: ["scrap-yard", "rustbelt-foundry"],
    houseCost: 50,
  },
  light_blue: {
    kind: "property",
    spaceIds: ["corner-bodega", "laundromat-row", "pawn-shop-plaza"],
    houseCost: 50,
  },
  pink: {
    kind: "property",
    spaceIds: ["indie-print-shop", "vinyl-vintage", "open-mic-cafe"],
    houseCost: 100,
  },
  orange: {
    kind: "property",
    spaceIds: ["big-box-outlet", "mall-of-commerce", "discount-depot"],
    houseCost: 100,
  },
  red: {
    kind: "property",
    spaceIds: [
      "ledger-co-accounting",
      "sterling-law-group",
      "ironclad-insurance",
    ],
    houseCost: 150,
  },
  yellow: {
    kind: "property",
    spaceIds: ["derrick-oil", "coalstack-energy", "solaris-power-plant"],
    houseCost: 150,
  },
  green: {
    kind: "property",
    spaceIds: ["byteworks-labs", "quantum-dynamics", "neuralnet-tower"],
    houseCost: 200,
  },
  dark_blue: {
    kind: "property",
    spaceIds: ["zenith-tower", "the-summit"],
    houseCost: 200,
  },
  railroad: {
    kind: "railroad",
    spaceIds: [
      "ironclad-freight",
      "continental-cargo",
      "harborline-shipping",
      "skyway-express",
    ],
  },
  utility: {
    kind: "utility",
    spaceIds: ["power-grid-utility", "aquaflow-water"],
  },
};
