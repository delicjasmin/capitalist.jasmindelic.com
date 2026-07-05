import type { PropertyGroup } from "@repo/types";

/** Original 6-color player palette — bright, high-contrast, distinct from any classic board game token colors. */
export const PLAYER_COLORS = [
  "#FF5A5F",
  "#0EA5E9",
  "#F5B700",
  "#8B5CF6",
  "#17A673",
  "#FB923C",
] as const;

/** Original property-tier palette for the "bright poster tycoon" board. */
export const GROUP_COLORS: Record<PropertyGroup, string> = {
  brown: "#B4623C",
  light_blue: "#38BDF8",
  pink: "#EC4899",
  orange: "#F97316",
  red: "#EF4444",
  yellow: "#FACC15",
  green: "#22C55E",
  dark_blue: "#4338CA",
  railroad: "#1F2937",
  utility: "#14B8A6",
};

/** Light text colors for contrast on color strips */
export const GROUP_TEXT_COLORS: Record<PropertyGroup, string> = {
  brown: "#ffffff",
  light_blue: "#0d1117",
  pink: "#ffffff",
  orange: "#ffffff",
  red: "#ffffff",
  yellow: "#1c1a24",
  green: "#ffffff",
  dark_blue: "#ffffff",
  railroad: "#ffffff",
  utility: "#ffffff",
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

export function isHorizontalTile(orientation: TileOrientation): boolean {
  return orientation === "bottom" || orientation === "top";
}

export interface TileContentLayout {
  textRotation: number;
  pieceRotation: number;
  /** Flex classes anchoring printed text toward the inner (center-facing) edge. */
  textClass: string;
  /** Flex classes placing pieces over the printed text. */
  pieceClass: string;
  isColumn: boolean;
}

export function getTileContentLayout(orientation: TileOrientation): TileContentLayout {
  switch (orientation) {
    case "bottom":
      return {
        textRotation: 0,
        pieceRotation: 0,
        textClass: "justify-start items-center pt-1",
        pieceClass: "justify-start items-center pt-[12%]",
        isColumn: true,
      };
    case "top":
      return {
        // Upright and readable from the default view; anchored toward the inner edge.
        textRotation: 0,
        pieceRotation: 0,
        textClass: "justify-end items-center pb-1",
        pieceClass: "justify-end items-center pb-[12%]",
        isColumn: true,
      };
    case "left":
      return {
        textRotation: 90,
        pieceRotation: 90,
        textClass: "justify-end items-center pr-1",
        pieceClass: "justify-end items-center pr-[12%]",
        isColumn: false,
      };
    case "right":
      return {
        textRotation: -90,
        pieceRotation: -90,
        textClass: "justify-start items-center pl-1",
        pieceClass: "justify-start items-center pl-[12%]",
        isColumn: false,
      };
    default:
      return {
        textRotation: 0,
        pieceRotation: 0,
        textClass: "justify-center items-center",
        pieceClass: "justify-center items-center",
        isColumn: true,
      };
  }
}

/** Rotate banner icons to face the board center on each edge. */
export function getBannerIconRotation(orientation: TileOrientation): number {
  switch (orientation) {
    case "bottom":
      return 0;
    case "top":
      return 180;
    case "left":
      return 90;
    case "right":
      return -90;
    default:
      return 0;
  }
}
