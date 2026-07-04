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

function getMinLevelInGroup(
  state: GameState,
  group: NonNullable<ReturnType<typeof getSpaceById>>["group"],
): number {
  if (!group) {
    return 0;
  }

  const ids = getColorGroupSpaceIds(group);
  return Math.min(...ids.map((id) => getLevel(state, id)));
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

  if (state.mortgaged[spaceId]) {
    return false;
  }

  if (!ownsMonopoly(state, playerId, space.group)) {
    return false;
  }

  if (hasMortgagedPropertyInGroup(state, space.group)) {
    return false;
  }

  const meta = getPropertyMeta(spaceId);

  if (!meta) {
    return false;
  }

  const level = getLevel(state, spaceId);
  const minLevel = getMinLevelInGroup(state, space.group);

  if (level > minLevel) {
    return false;
  }

  const player = state.players.find((entry) => entry.playerId === playerId);

  if (!player || player.cash < meta.houseCost) {
    return false;
  }

  if (level < 4) {
    return state.houseSupply > 0;
  }

  if (level === 4) {
    return state.hotelSupply > 0 && getLevel(state, spaceId) === 4;
  }

  return false;
}

export function buildHouse(
  state: GameState,
  playerId: string,
  spaceId: string,
): GameState {
  const space = getSpaceById(spaceId);
  const meta = getPropertyMeta(spaceId);

  if (!space || !meta || !canBuildHouse(state, playerId, spaceId)) {
    throw new Error("Cannot build on this property");
  }

  let next = chargePlayer(state, playerId, meta.houseCost);
  next = cloneState(next);
  const level = getLevel(next, spaceId);

  if (level < 4) {
    next.houseSupply -= 1;
    next = setLevel(next, spaceId, (level + 1) as BuildingLevel);
  } else {
    next.hotelSupply -= 1;
    next.houseSupply += 4;
    next = setLevel(next, spaceId, 5);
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

  const level = getLevel(state, spaceId);

  if (level === 0) {
    return false;
  }

  const maxLevel = Math.max(
    ...getColorGroupSpaceIds(space.group).map((id) => getLevel(state, id)),
  );

  return level === maxLevel;
}

export function sellHouse(
  state: GameState,
  playerId: string,
  spaceId: string,
): GameState {
  const meta = getPropertyMeta(spaceId);

  if (!meta || !canSellHouse(state, playerId, spaceId)) {
    throw new Error("Cannot sell building on this property");
  }

  let next = cloneState(state);
  const level = getLevel(next, spaceId);
  const refund = Math.floor(meta.houseCost / 2);

  next = creditPlayer(next, playerId, refund);

  if (level === 5) {
    if (next.houseSupply < 4) {
      throw new Error("Bank has insufficient houses to break down hotel");
    }

    next.hotelSupply += 1;
    next.houseSupply -= 4;
    next = setLevel(next, spaceId, 4);
  } else {
    next.houseSupply += 1;
    next = setLevel(next, spaceId, (level - 1) as BuildingLevel);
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
