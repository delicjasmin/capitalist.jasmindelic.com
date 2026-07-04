import { BOARD_SPACES } from "@repo/shared";
import type { GameState, PropertyGroup } from "@repo/types";

export function getGroupSpaceIds(group: PropertyGroup): string[] {
  return BOARD_SPACES.filter((space) => space.group === group).map(
    (space) => space.id,
  );
}

export function getColorGroupSpaceIds(group: PropertyGroup): string[] {
  return BOARD_SPACES.filter(
    (space) => space.group === group && space.kind === "property",
  ).map((space) => space.id);
}

export function ownsMonopoly(
  state: GameState,
  playerId: string,
  group: PropertyGroup,
): boolean {
  const spaces = getColorGroupSpaceIds(group);

  if (spaces.length === 0) {
    return false;
  }

  return spaces.every(
    (spaceId) =>
      state.ownership[spaceId] === playerId && !state.mortgaged[spaceId],
  );
}

export function ownsProperty(
  state: GameState,
  playerId: string,
  spaceId: string,
): boolean {
  return state.ownership[spaceId] === playerId;
}

export function countBuildingsInGroup(
  state: GameState,
  group: PropertyGroup,
): number {
  return getColorGroupSpaceIds(group).reduce((total, spaceId) => {
    const level = state.buildings[spaceId] ?? 0;
    return total + (level === 5 ? 4 : level);
  }, 0);
}

export function hasMortgagedPropertyInGroup(
  state: GameState,
  group: PropertyGroup,
): boolean {
  return getColorGroupSpaceIds(group).some(
    (spaceId) => state.mortgaged[spaceId],
  );
}

export function getPlayerProperties(
  state: GameState,
  playerId: string,
): string[] {
  return Object.entries(state.ownership)
    .filter(([, ownerId]) => ownerId === playerId)
    .map(([spaceId]) => spaceId);
}
