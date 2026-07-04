import type { PropertyGroup } from "@repo/types";

export const PLAYER_COLORS = [
  "#ef4444",
  "#3b82f6",
  "#eab308",
  "#a855f7",
  "#14b8a6",
  "#f97316",
] as const;

export const GROUP_COLORS: Record<PropertyGroup, string> = {
  brown: "#6B3E26",
  light_blue: "#8FD3FE",
  pink: "#D94A9A",
  orange: "#F7941D",
  red: "#ED1B24",
  yellow: "#FFEF00",
  green: "#1B9245",
  dark_blue: "#0072BB",
  railroad: "#1F2937",
  utility: "#E5E7EB",
};

export type TileOrientation = "corner" | "bottom" | "left" | "top" | "right";

export interface GridPosition {
  col: number;
  row: number;
  orientation: TileOrientation;
}

/** Maps board index (0–39) to an 11×11 CSS grid cell. */
export function getSpaceGridPosition(index: number): GridPosition {
  if (index === 0) {
    return { col: 10, row: 10, orientation: "corner" };
  }

  if (index >= 1 && index <= 9) {
    return { col: 10 - index, row: 10, orientation: "bottom" };
  }

  if (index === 10) {
    return { col: 0, row: 10, orientation: "corner" };
  }

  if (index >= 11 && index <= 19) {
    return { col: 0, row: 20 - index, orientation: "left" };
  }

  if (index === 20) {
    return { col: 0, row: 0, orientation: "corner" };
  }

  if (index >= 21 && index <= 29) {
    return { col: index - 20, row: 0, orientation: "top" };
  }

  if (index === 30) {
    return { col: 10, row: 0, orientation: "corner" };
  }

  return { col: 10, row: index - 30, orientation: "right" };
}

export function getPlayerColor(seat: number): string {
  return PLAYER_COLORS[seat % PLAYER_COLORS.length] ?? PLAYER_COLORS[0];
}
