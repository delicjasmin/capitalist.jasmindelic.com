import { mortgageValue, PROPERTY_GROUPS, unmortgageCost } from "@repo/shared";
import type {
  BuildingLevel,
  GameState,
  PropertyGroup,
  PurchasableSpace,
} from "@repo/types";
import { ownsStreet } from "./properties";
import { chargePlayer, creditPlayer } from "./rent";
import { cloneState } from "./state";

function setGroupLevels(
  buildings: GameState["buildings"],
  spaceIds: readonly string[],
  level: BuildingLevel,
): void {
  for (const id of spaceIds) {
    if (level === 0) {
      delete buildings[id];
    } else {
      buildings[id] = level;
    }
  }
}

export function groupBuildingLevel(
  state: GameState,
  group: PropertyGroup,
): number {
  const leadId = PROPERTY_GROUPS[group].spaceIds[0];
  return leadId ? (state.buildings[leadId] ?? 0) : 0;
}

export function getGroupBuildCost(group: PropertyGroup): number {
  const groupDef = PROPERTY_GROUPS[group];
  if (groupDef.kind !== "property") {
    return 0;
  }
  return groupDef.houseCost * groupDef.spaceIds.length;
}

export function getHouseSellRefund(group: PropertyGroup): number {
  const groupDef = PROPERTY_GROUPS[group];
  if (groupDef.kind !== "property") {
    return 0;
  }
  return Math.floor(groupDef.houseCost / 2);
}

export function getGroupSellRefund(group: PropertyGroup): number {
  return getHouseSellRefund(group) * PROPERTY_GROUPS[group].spaceIds.length;
}

export function canBuildHouse(
  state: GameState,
  playerId: string,
  space: PurchasableSpace,
): boolean {
  if (state.phase !== "turn_end" && state.phase !== "roll") {
    return false;
  }

  if (state.players[state.currentTurnIndex]?.playerId !== playerId) {
    return false;
  }

  if (space.kind !== "property") {
    return false;
  }

  if (!ownsStreet(state, playerId, space.group)) {
    return false;
  }

  const groupIds = PROPERTY_GROUPS[space.group].spaceIds;
  const level = groupBuildingLevel(state, space.group);

  if (level >= 5) {
    return false;
  }

  const player = state.players.find((entry) => entry.playerId === playerId);
  const totalCost = getGroupBuildCost(space.group);

  if (!player || player.cash < totalCost) {
    return false;
  }

  if (level < 4) {
    return state.houseSupply >= groupIds.length;
  }

  return state.hotelSupply >= groupIds.length;
}

export function buildHouse(
  state: GameState,
  playerId: string,
  space: PurchasableSpace,
): GameState {
  if (!canBuildHouse(state, playerId, space)) {
    throw new Error("Cannot build on this property");
  }

  const groupIds = PROPERTY_GROUPS[space.group].spaceIds;
  const level = groupBuildingLevel(state, space.group);
  const totalCost = getGroupBuildCost(space.group);

  const next = chargePlayer(state, playerId, totalCost);

  if (level < 4) {
    next.houseSupply -= groupIds.length;
    setGroupLevels(next.buildings, groupIds, (level + 1) as BuildingLevel);
  } else {
    next.hotelSupply -= groupIds.length;
    next.houseSupply += 4 * groupIds.length;
    setGroupLevels(next.buildings, groupIds, 5);
  }

  return next;
}

export function canSellHouse(
  state: GameState,
  playerId: string,
  space: PurchasableSpace,
): boolean {
  if (space.kind !== "property") {
    return false;
  }

  if (!ownsStreet(state, playerId, space.group)) {
    return false;
  }

  return groupBuildingLevel(state, space.group) > 0;
}

export function sellHouse(
  state: GameState,
  playerId: string,
  space: PurchasableSpace,
): GameState {
  if (!canSellHouse(state, playerId, space)) {
    throw new Error("Cannot sell building on this property");
  }

  const groupIds = PROPERTY_GROUPS[space.group].spaceIds;
  const level = groupBuildingLevel(state, space.group);
  const totalRefund = getGroupSellRefund(space.group);

  const next = creditPlayer(state, playerId, totalRefund);

  if (level === 5) {
    if (next.houseSupply < 4 * groupIds.length) {
      throw new Error("Bank has insufficient houses to break down hotel");
    }

    next.hotelSupply += groupIds.length;
    next.houseSupply -= 4 * groupIds.length;
    setGroupLevels(next.buildings, groupIds, 4);
  } else {
    next.houseSupply += groupIds.length;
    setGroupLevels(next.buildings, groupIds, (level - 1) as BuildingLevel);
  }

  return next;
}

export function mortgageBlockReason(
  state: GameState,
  playerId: string,
  space: PurchasableSpace,
): string | null {
  if (state.ownership[space.id] !== playerId) {
    return "Cannot mortgage";
  }

  if (state.mortgaged[space.id]) {
    return "Already mortgaged";
  }

  if ((state.buildings[space.id] ?? 0) > 0) {
    return "Sell buildings first";
  }

  if (space.kind === "property") {
    const hasBuildings = PROPERTY_GROUPS[space.group].spaceIds.some(
      (id) => (state.buildings[id] ?? 0) > 0,
    );
    if (hasBuildings) {
      return "Sell buildings on this color set first";
    }
  }

  return null;
}

export function canMortgage(
  state: GameState,
  playerId: string,
  space: PurchasableSpace,
): boolean {
  return mortgageBlockReason(state, playerId, space) === null;
}

export function mortgageProperty(
  state: GameState,
  playerId: string,
  space: PurchasableSpace,
): GameState {
  if (!canMortgage(state, playerId, space)) {
    throw new Error("Cannot mortgage this property");
  }

  const next = creditPlayer(state, playerId, mortgageValue(space.price));
  next.mortgaged[space.id] = true;
  return next;
}

export function unmortgageBlockReason(
  state: GameState,
  playerId: string,
  space: PurchasableSpace,
): string | null {
  if (state.ownership[space.id] !== playerId) {
    return "Cannot unmortgage";
  }

  if (!state.mortgaged[space.id]) {
    return "Not mortgaged";
  }

  const cost = unmortgageCost(space.price);
  const player = state.players.find((entry) => entry.playerId === playerId);

  if (!player || player.cash < cost) {
    return `Need $${cost} cash`;
  }

  return null;
}

export function canUnmortgage(
  state: GameState,
  playerId: string,
  space: PurchasableSpace,
): boolean {
  return unmortgageBlockReason(state, playerId, space) === null;
}

export function unmortgageProperty(
  state: GameState,
  playerId: string,
  space: PurchasableSpace,
): GameState {
  if (!canUnmortgage(state, playerId, space)) {
    throw new Error("Cannot unmortgage this property");
  }

  const cost = unmortgageCost(space.price);

  const next = chargePlayer(state, playerId, cost);
  delete next.mortgaged[space.id];
  return next;
}

export function returnAllBuildingsToBank(
  state: GameState,
  playerId: string,
): GameState {
  const next = cloneState(state);

  for (const spaceId of Object.keys(next.buildings)) {
    if (next.ownership[spaceId] !== playerId) {
      continue;
    }

    const level = next.buildings[spaceId] ?? 0;

    if (level === 5) {
      next.hotelSupply += 1;
      delete next.buildings[spaceId];
    } else {
      next.houseSupply += level;
      delete next.buildings[spaceId];
    }
  }

  return next;
}
