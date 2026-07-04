import type { SpaceDefinition } from "@repo/types";
import { BOARD_SIZE, BOARD_SPACES } from "./constants";

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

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
