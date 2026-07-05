import { BOARD_SIZE } from "@repo/shared";

export function isDebugActionsEnabled(): boolean {
  return (
    process.env.ALLOW_GAME_DEBUG === "true" ||
    process.env.NODE_ENV !== "production"
  );
}

export function assertDebugSpaceIndex(spaceIndex: number): void {
  if (!Number.isInteger(spaceIndex) || spaceIndex < 0 || spaceIndex >= BOARD_SIZE) {
    throw new Error(`Space index must be between 0 and ${BOARD_SIZE - 1}`);
  }
}
