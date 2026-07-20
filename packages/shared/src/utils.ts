import type { SpaceDefinition } from "@repo/types";
import { BOARD_SIZE, BOARD_SPACES, GAME_CODE_LENGTH } from "./constants";

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const GAME_CODE_PATTERN = new RegExp(`^[${CODE_CHARS}]{${GAME_CODE_LENGTH}}$`);

export function getSpace(index: number): SpaceDefinition {
  const normalized = ((index % BOARD_SIZE) + BOARD_SIZE) % BOARD_SIZE;
  const space = BOARD_SPACES[normalized];

  if (!space) {
    throw new Error(`Invalid board index: ${index}`);
  }

  return space;
}

export function getSpaceById(id: string): SpaceDefinition | undefined {
  return BOARD_SPACES.find((space) => space.id === id);
}

export function isGameCode(value: string): boolean {
  return GAME_CODE_PATTERN.test(value.trim().toUpperCase());
}

export function gameLookupFromRouteParam(
  param: string,
): { gameId: string } | { code: string } {
  const normalized = param.trim().toUpperCase();

  if (isGameCode(normalized)) {
    return { code: normalized };
  }

  return { gameId: param };
}

export function gamePathFromCode(code: string): string {
  return `/game/${code.trim().toUpperCase()}`;
}

export function generateGameCode(length = 6): string {
  let code = "";

  for (let i = 0; i < length; i += 1) {
    const index = Math.floor(Math.random() * CODE_CHARS.length);
    code += CODE_CHARS[index];
  }

  return code;
}

export function isPurchasable(space: SpaceDefinition): boolean {
  return (
    space.kind === "property" ||
    space.kind === "railroad" ||
    space.kind === "utility"
  );
}

export function railroadRent(ownedCount: number): number {
  if (ownedCount < 1) {
    return 0;
  }

  return 25 * 2 ** (ownedCount - 1);
}
