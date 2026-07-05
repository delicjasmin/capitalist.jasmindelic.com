import {
  getPropertyMeta,
  getSpaceById,
  HOTEL_SUPPLY,
  HOUSE_SUPPLY,
  UNMORTGAGE_INTEREST,
} from "@repo/shared";
import type { BuildingLevel, GameState } from "@repo/types";
import {
  getColorGroupSpaceIds,
  hasMortgagedPropertyInGroup,
  ownsMonopoly,
  ownsProperty,
} from "./properties";
import { chargePlayer, creditPlayer } from "./rent";
import { cloneState } from "./state";

function getLevel(state: GameState, spaceId: string): BuildingLevel {
  return state.buildings[spaceId] ?? 0;
}

function setLevel(
  state: GameState,
  spaceId: string,
  level: BuildingLevel,
): GameState {
  const next = cloneState(state);

  if (level === 0) {
    delete next.buildings[spaceId];
  } else {
    next.buildings[spaceId] = level;
  }

  return next;
}

function getGroupLevels(
  state: GameState,
  group: NonNullable<ReturnType<typeof getSpaceById>>["group"],
): BuildingLevel[] {
  if (!group) {
    return [];
  }

  return getColorGroupSpaceIds(group).map((id) => getLevel(state, id));
}

function groupLevelsAreEven(levels: BuildingLevel[]): boolean {
  if (levels.length === 0) {
    return false;
  }

  return levels.every((level) => level === levels[0]);
}

function getGroupBuildCost(
  group: NonNullable<ReturnType<typeof getSpaceById>>["group"],
): number {
  if (!group) {
    return 0;
  }

  return getColorGroupSpaceIds(group).reduce((total, spaceId) => {
    const meta = getPropertyMeta(spaceId);
    return total + (meta?.houseCost ?? 0);
  }, 0);
}

export { getGroupBuildCost };

export function getGroupBuildingLevel(
  state: GameState,
  group: NonNullable<ReturnType<typeof getSpaceById>>["group"],
): BuildingLevel | null {
  const levels = getGroupLevels(state, group);

  if (!groupLevelsAreEven(levels)) {
    return null;
  }

  return levels[0] ?? null;
}

export function canBuildHouse(
  state: GameState,
  playerId: string,
  spaceId: string,
): boolean {
  const space = getSpaceById(spaceId);

  if (!space || space.kind !== "property" || !space.group) {
    return false;
  }

  if (!ownsProperty(state, playerId, spaceId)) {
    return false;
  }

  if (!ownsMonopoly(state, playerId, space.group)) {
    return false;
  }

  if (hasMortgagedPropertyInGroup(state, space.group)) {
    return false;
  }

  const groupIds = getColorGroupSpaceIds(space.group);
  const levels = getGroupLevels(state, space.group);

  if (!groupLevelsAreEven(levels)) {
    return false;
  }

  const level = levels[0] ?? 0;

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
  spaceId: string,
): GameState {
  const space = getSpaceById(spaceId);

  if (!space || !canBuildHouse(state, playerId, spaceId)) {
    throw new Error("Cannot build on this property");
  }

  const groupIds = getColorGroupSpaceIds(space.group!);
  const level = getLevel(state, groupIds[0]!);
  const totalCost = getGroupBuildCost(space.group);

  let next = chargePlayer(state, playerId, totalCost);
  next = cloneState(next);

  if (level < 4) {
    next.houseSupply -= groupIds.length;

    for (const id of groupIds) {
      next = setLevel(next, id, (level + 1) as BuildingLevel);
    }
  } else {
    next.hotelSupply -= groupIds.length;
    next.houseSupply += 4 * groupIds.length;

    for (const id of groupIds) {
      next = setLevel(next, id, 5);
    }
  }

  return next;
}

export function canSellHouse(
  state: GameState,
  playerId: string,
  spaceId: string,
): boolean {
  const space = getSpaceById(spaceId);

  if (!space || space.kind !== "property" || !space.group) {
    return false;
  }

  if (!ownsProperty(state, playerId, spaceId)) {
    return false;
  }

  const groupIds = getColorGroupSpaceIds(space.group);
  const levels = getGroupLevels(state, space.group);

  if (!groupLevelsAreEven(levels) || (levels[0] ?? 0) === 0) {
    return false;
  }

  return groupIds.every((id) => state.ownership[id] === playerId);
}

export function sellHouse(
  state: GameState,
  playerId: string,
  spaceId: string,
): GameState {
  const space = getSpaceById(spaceId);

  if (!space || !canSellHouse(state, playerId, spaceId)) {
    throw new Error("Cannot sell building on this property");
  }

  const groupIds = getColorGroupSpaceIds(space.group!);
  const level = getLevel(state, groupIds[0]!);
  const totalRefund = groupIds.reduce((total, id) => {
    const meta = getPropertyMeta(id);
    return total + Math.floor((meta?.houseCost ?? 0) / 2);
  }, 0);

  let next = creditPlayer(state, playerId, totalRefund);
  next = cloneState(next);

  if (level === 5) {
    if (next.houseSupply < 4 * groupIds.length) {
      throw new Error("Bank has insufficient houses to break down hotel");
    }

    next.hotelSupply += groupIds.length;
    next.houseSupply -= 4 * groupIds.length;

    for (const id of groupIds) {
      next = setLevel(next, id, 4);
    }
  } else {
    next.houseSupply += groupIds.length;

    for (const id of groupIds) {
      next = setLevel(next, id, (level - 1) as BuildingLevel);
    }
  }

  return next;
}

export function canMortgage(
  state: GameState,
  playerId: string,
  spaceId: string,
): boolean {
  const space = getSpaceById(spaceId);

  if (!space?.price || !ownsProperty(state, playerId, spaceId)) {
    return false;
  }

  if (state.mortgaged[spaceId] || getLevel(state, spaceId) > 0) {
    return false;
  }

  if (space.group && space.kind === "property") {
    const levels = getColorGroupSpaceIds(space.group).map((id) =>
      getLevel(state, id),
    );

    if (levels.some((level) => level > 0)) {
      return false;
    }
  }

  return true;
}

export function mortgageProperty(
  state: GameState,
  playerId: string,
  spaceId: string,
): GameState {
  const space = getSpaceById(spaceId);

  if (!space?.price || !canMortgage(state, playerId, spaceId)) {
    throw new Error("Cannot mortgage this property");
  }

  let next = creditPlayer(state, playerId, Math.floor(space.price / 2));
  next = cloneState(next);
  next.mortgaged[spaceId] = true;
  return next;
}

export function canUnmortgage(
  state: GameState,
  playerId: string,
  spaceId: string,
): boolean {
  const space = getSpaceById(spaceId);

  if (!space?.price || !ownsProperty(state, playerId, spaceId)) {
    return false;
  }

  if (!state.mortgaged[spaceId]) {
    return false;
  }

  const cost = Math.ceil(
    Math.floor(space.price / 2) * (1 + UNMORTGAGE_INTEREST),
  );
  const player = state.players.find((entry) => entry.playerId === playerId);

  return !!player && player.cash >= cost;
}

export function unmortgageProperty(
  state: GameState,
  playerId: string,
  spaceId: string,
): GameState {
  const space = getSpaceById(spaceId);

  if (!space?.price || !canUnmortgage(state, playerId, spaceId)) {
    throw new Error("Cannot unmortgage this property");
  }

  const cost = Math.ceil(
    Math.floor(space.price / 2) * (1 + UNMORTGAGE_INTEREST),
  );

  let next = chargePlayer(state, playerId, cost);
  next = cloneState(next);
  delete next.mortgaged[spaceId];
  return next;
}

export function returnAllBuildingsToBank(
  state: GameState,
  playerId: string,
): GameState {
  let next = cloneState(state);

  for (const spaceId of Object.keys(next.buildings)) {
    if (next.ownership[spaceId] !== playerId) {
      continue;
    }

    const level = getLevel(next, spaceId);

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
