import { getDeedById, isStreetGroup, PROPERTY_GROUPS } from "@repo/shared";
import {
  COLOR_GROUP_ORDER,
  type GameState,
  type PropertyGroup,
  type PurchasableSpace,
} from "@repo/types";

export function countOwnedInGroup(
  state: GameState,
  playerId: string,
  group: PropertyGroup,
): number {
  return PROPERTY_GROUPS[group].spaceIds.filter(
    (spaceId) => state.ownership[spaceId] === playerId,
  ).length;
}

export function ownsStreet(
  state: GameState,
  playerId: string,
  group: PropertyGroup,
): boolean {
  if (!isStreetGroup(group)) {
    return false;
  }

  return PROPERTY_GROUPS[group].spaceIds.every(
    (spaceId) =>
      state.ownership[spaceId] === playerId && !state.mortgaged[spaceId],
  );
}

export function getPlayerProperties(
  state: GameState,
  playerId: string,
): PurchasableSpace[] {
  const spaces: PurchasableSpace[] = [];

  for (const [spaceId, ownerId] of Object.entries(state.ownership)) {
    if (ownerId !== playerId) {
      continue;
    }

    const space = getDeedById(spaceId);
    if (space) {
      spaces.push(space);
    }
  }

  return spaces;
}

const COLOR_GROUP_RANK = Object.fromEntries(
  COLOR_GROUP_ORDER.map((group, index) => [group, index]),
) as Record<PropertyGroup, number>;

export function sortSpacesByGroup(
  spaces: PurchasableSpace[],
): PurchasableSpace[] {
  return [...spaces].sort((a, b) => {
    const byGroup = COLOR_GROUP_RANK[a.group] - COLOR_GROUP_RANK[b.group];
    return byGroup !== 0 ? byGroup : a.index - b.index;
  });
}

export function groupOwnedDeeds(
  state: GameState,
  playerId: string,
): Map<PropertyGroup, PurchasableSpace[]> {
  const byGroup = new Map<PropertyGroup, PurchasableSpace[]>();

  for (const space of sortSpacesByGroup(getPlayerProperties(state, playerId))) {
    const bucket = byGroup.get(space.group);
    if (bucket) {
      bucket.push(space);
    } else {
      byGroup.set(space.group, [space]);
    }
  }

  return byGroup;
}
