import { BOARD_SIZE } from "@repo/shared";

export function isDebugActionsEnabled(): boolean {
  // Production builds must set NODE_ENV=production. Debug actions stay off
  // unless ALLOW_GAME_DEBUG is explicitly "true" (never set that in production).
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
