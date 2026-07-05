import { motion } from "framer-motion";
import type { ReactNode } from "react";
import type { SpaceDefinition } from "@repo/types";
import {
  AuditIcon,
  BailoutIcon,
  BoltIcon,
  GoToJailIcon,
  PaydayIcon,
  TaxIcon,
  TrainIcon,
  VaultIcon,
  WaterIcon,
  WildcardIcon,
} from "./board-icons";
import {
  getBannerIconRotation,
  getTileContentLayout,
  GROUP_COLORS,
  isHorizontalTile,
  type TileOrientation,
} from "./board-layout";
import { PlayerPawn } from "./player-pawn";

interface Occupant {
  playerId: string;
  seat: number;
  name: string;
  color: string;
}

interface BoardTileProps {
  space: SpaceDefinition;
  orientation: TileOrientation;
  ownerColor: string | null;
  buildingLevel: number;
  mortgaged: boolean;
  occupants: Occupant[];
  highlighted: boolean;
  pending: boolean;
  freeParkingPot?: number;
}

function getBuildingsContainerClass(orientation: TileOrientation): string {
  switch (orientation) {
    case "bottom":
      return "flex h-full w-full items-end justify-center";
    case "top":
      return "flex h-full w-full items-start justify-center";
    case "left":
      return "flex h-full w-full flex-col items-start justify-center";
    case "right":
      return "flex h-full w-full flex-col items-end justify-center";
    default:
      return "flex h-full w-full items-center justify-center";
  }
}

function getHouseRotation(orientation: TileOrientation): number {
  switch (orientation) {
    case "left":
      return 90;
    case "right":
      return -90;
    default:
      return 0;
  }
}

function ColorBanner({
  color,
  orientation,
  edge,
  icon,
  buildings,
}: {
  color: string;
  orientation: TileOrientation;
  edge: "inner" | "outer";
  icon?: ReactNode;
  buildings?: ReactNode;
}) {
  const isHorizontal = isHorizontalTile(orientation);
  const hasBuildings = Boolean(buildings);

  let sizeClass: string;
  let borderClass: string;
  let alignClass: string;

  if (isHorizontal) {
    sizeClass =
      edge === "inner"
        ? "h-[26%] min-h-[6px] w-full shrink-0"
        : hasBuildings
          ? "h-[22%] min-h-[10px] w-full shrink-0"
          : "h-[16%] min-h-[4px] w-full shrink-0";

    if (orientation === "bottom") {
      borderClass = edge === "inner" ? "border-b border-ink/30" : "border-t border-ink/40";
      alignClass =
        edge === "outer" && hasBuildings
          ? "items-end justify-center"
          : "items-center justify-center";
    } else {
      borderClass = edge === "inner" ? "border-t border-ink/30" : "border-b border-ink/40";
      alignClass =
        edge === "outer" && hasBuildings
          ? "items-start justify-center"
          : "items-center justify-center";
    }
  } else {
    sizeClass =
      edge === "inner"
        ? "h-full w-[26%] min-w-[6px] shrink-0"
        : hasBuildings
          ? "h-full w-[24%] min-w-[12px] shrink-0"
          : "h-full w-[16%] min-w-[4px] shrink-0";

    if (orientation === "left") {
      borderClass = edge === "inner" ? "border-l border-ink/30" : "border-r border-ink/40";
      alignClass =
        edge === "outer" && hasBuildings
          ? "items-start justify-center"
          : "items-center justify-center";
    } else {
      borderClass = edge === "inner" ? "border-r border-ink/30" : "border-l border-ink/40";
      alignClass =
        edge === "outer" && hasBuildings
          ? "items-end justify-center"
          : "items-center justify-center";
    }
  }

  return (
    <div
      className={`flex overflow-hidden ${alignClass} ${sizeClass} ${borderClass}`}
      style={{
        backgroundColor: color,
        backgroundImage:
          "linear-gradient(135deg, rgba(255,255,255,0.18) 0%, transparent 60%)",
      }}
    >
      {buildings ? (
        <div
          className={`${getBuildingsContainerClass(orientation)} px-0.5 py-0.5`}
        >
          {buildings}
        </div>
      ) : null}
      {icon ? (
        <div
          className="flex h-[80%] max-h-5 w-full items-center justify-center px-0.5 [&_svg]:h-full [&_svg]:w-auto"
          style={{ transform: `rotate(${getBannerIconRotation(orientation)}deg)` }}
        >
          {icon}
        </div>
      ) : null}
    </div>
  );
}

function BuildingDots({
  level,
  compact = false,
  orientation,
}: {
  level: number;
  compact?: boolean;
  orientation: TileOrientation;
}) {
  if (level === 0) return null;

  const isHorizontal = isHorizontalTile(orientation);
  const houseSize = compact
    ? "clamp(6px, 1.2vw, 10px)"
    : "clamp(8px, 1.65vw, 14px)";
  const rotation = getHouseRotation(orientation);
  const stackClass = isHorizontal
    ? "flex flex-row items-center justify-center gap-px"
    : "flex flex-col items-center justify-center gap-px";

  if (level === 5) {
    return (
      <span
        className="rounded-sm border border-ink/70 px-0.5 py-px font-black leading-none text-white"
        style={{
          backgroundColor: "#DC2626",
          fontSize: compact
            ? "clamp(0.34rem, 0.95vw, 0.46rem)"
            : "clamp(0.42rem, 1.15vw, 0.58rem)",
          transform: rotation ? `rotate(${rotation}deg)` : undefined,
        }}
      >
        HQ
      </span>
    );
  }

  return (
    <div className={stackClass}>
      {Array.from({ length: level }).map((_, i) => (
        <svg
          key={i}
          viewBox="0 0 14 16"
          aria-hidden
          style={{
            width: houseSize,
            height: houseSize,
            transform: rotation ? `rotate(${rotation}deg)` : undefined,
          }}
        >
          <path
            d="M7 1.5 L13 6.5 V14.5 H1 V6.5 Z"
            fill="#17A673"
            stroke="#1c1a24"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <path
            d="M5.5 14.5 V9.5 H8.5 V14.5"
            fill="#0f766e"
            stroke="#1c1a24"
            strokeWidth="0.8"
          />
          <rect x="3.5" y="8" width="2" height="2" fill="#ecfdf5" stroke="#1c1a24" strokeWidth="0.5" />
        </svg>
      ))}
    </div>
  );
}

function PaydayCorner() {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-0.5 border-b-4 border-gold/50 bg-[#FFFCF3] p-1">
      <PaydayIcon className="h-7 w-7 sm:h-9 sm:w-9" />
      <span
        className="board-tile-text text-center font-display font-black text-ink"
        style={{ fontSize: "clamp(0.5rem, 1.5vw, 0.75rem)", letterSpacing: "0.04em" }}
      >
        PAYDAY
      </span>
      <span
        className="board-tile-text text-center font-semibold text-ink-soft"
        style={{ fontSize: "clamp(0.34rem, 0.95vw, 0.48rem)" }}
      >
        Collect $200
      </span>
    </div>
  );
}

function AuditCorner() {
  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center gap-1 overflow-hidden border-r-4 border-sky/40 bg-[#FFFCF3] p-1">
      <AuditIcon className="h-7 w-7 sm:h-9 sm:w-9" />
      <span
        className="board-tile-text text-center font-display font-black leading-tight text-ink"
        style={{ fontSize: "clamp(0.38rem, 1.05vw, 0.58rem)" }}
      >
        The Audit
        <br />
        Office
      </span>
      <span
        className="absolute bottom-1 left-1 font-semibold text-ink-soft"
        style={{ fontSize: "clamp(0.24rem, 0.65vw, 0.36rem)" }}
      >
        Just reviewing
      </span>
    </div>
  );
}

function VaultCorner({ jackpot }: { jackpot: number }) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-0.5 border-t-4 border-violet/40 bg-[#FFFCF3] p-1">
      <VaultIcon className="h-7 w-7 sm:h-9 sm:w-9" />
      <span
        className="board-tile-text text-center font-display font-black text-ink"
        style={{ fontSize: "clamp(0.38rem, 1.05vw, 0.58rem)" }}
      >
        The Vault
      </span>
      <span
        className="board-tile-text font-display font-black text-violet"
        style={{ fontSize: "clamp(0.55rem, 1.6vw, 0.85rem)" }}
      >
        ${jackpot.toLocaleString()}
      </span>
    </div>
  );
}

function GoToJailCorner() {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-0.5 border-l-4 border-crimson/40 bg-[#FFFCF3] p-1">
      <GoToJailIcon className="h-8 w-8 sm:h-10 sm:w-10" />
      <span
        className="board-tile-text text-center font-display font-black leading-tight text-crimson"
        style={{ fontSize: "clamp(0.34rem, 0.95vw, 0.52rem)", letterSpacing: "0.02em" }}
      >
        Go to
        <br />
        Audit!
      </span>
    </div>
  );
}

function BannerSpaceIcon({ space }: { space: SpaceDefinition }) {
  switch (space.kind) {
    case "chance":
      return <WildcardIcon className="brightness-110 drop-shadow-sm" />;
    case "community_chest":
      return <BailoutIcon />;
    case "railroad":
      return <TrainIcon className="text-white" />;
    case "utility":
      return space.name.includes("Water") ? (
        <WaterIcon className="text-white" />
      ) : (
        <BoltIcon className="text-ink" />
      );
    case "tax":
      return <TaxIcon />;
    default:
      return null;
  }
}

function hasBannerIcon(space: SpaceDefinition): boolean {
  return (
    space.kind === "chance" ||
    space.kind === "community_chest" ||
    space.kind === "railroad" ||
    space.kind === "utility" ||
    space.kind === "tax"
  );
}

function stripColor(space: SpaceDefinition): string | null {
  if (space.group && space.group in GROUP_COLORS) {
    return GROUP_COLORS[space.group];
  }
  if (space.kind === "chance") {
    return "#F97316";
  }
  if (space.kind === "community_chest") {
    return "#EC4899";
  }
  if (space.kind === "tax") {
    return "#E5E7EB";
  }
  return null;
}

function formatTileName(name: string): string {
  return name
    .replace(" Company", "")
    .replace(" Co.", "")
    .replace(" Utility", "")
    .replace(" Accounting", "")
    .replace(" Group", "")
    .replace(" Insurance", "")
    .replace(" Shipping", "")
    .replace(" Lines", "")
    .replace(" Plant", "")
    .toUpperCase();
}

function pawnPlacementClass(orientation: TileOrientation): string {
  switch (orientation) {
    case "bottom":
      return "justify-start items-center pt-[12%]";
    case "top":
      return "justify-end items-center pb-[12%]";
    case "left":
      return "justify-end items-center pr-[12%]";
    case "right":
      return "justify-start items-center pl-[12%]";
    default:
      return "justify-center items-center";
  }
}

function PawnStack({
  occupants,
  orientation = "corner",
}: {
  occupants: Occupant[];
  orientation?: TileOrientation;
}) {
  return (
    <div
      className={`pointer-events-none absolute inset-0 z-20 flex ${pawnPlacementClass(orientation)}`}
    >
      <div className="flex flex-wrap items-end justify-center gap-px">
        {occupants.map((occupant, index) => (
          <motion.div
            key={occupant.playerId}
            layoutId={`pawn-${occupant.playerId}`}
            transition={{ type: "spring", stiffness: 260, damping: 24 }}
            style={{
              marginLeft: index > 0 ? -4 : 0,
              zIndex: index + 1,
            }}
          >
            <PlayerPawn color={occupant.color} label={occupant.name} size="md" />
          </motion.div>
        ))}
      </div>
    </div>
  );
}

function TileBody({
  space,
  orientation,
  groupColor,
  ownerColor,
  buildingLevel,
  children,
}: {
  space: SpaceDefinition;
  orientation: TileOrientation;
  groupColor: string | null;
  ownerColor: string | null;
  buildingLevel: number;
  children: ReactNode;
}) {
  const bannerIcon = hasBannerIcon(space) ? (
    <BannerSpaceIcon space={space} />
  ) : null;

  const ownerBuildings =
    ownerColor && buildingLevel > 0 ? (
      <BuildingDots level={buildingLevel} compact orientation={orientation} />
    ) : null;

  const groupStrip = groupColor ? (
    <ColorBanner
      color={groupColor}
      orientation={orientation}
      edge="inner"
      icon={bannerIcon}
    />
  ) : null;
  const ownerStrip = ownerColor ? (
    <ColorBanner
      color={ownerColor}
      orientation={orientation}
      edge="outer"
      buildings={ownerBuildings}
    />
  ) : null;

  const content = (
    <div className="relative flex min-h-0 min-w-0 flex-1 items-center justify-center overflow-hidden p-0.5">
      {children}
    </div>
  );

  if (orientation === "bottom") {
    return (
      <div className="flex h-full w-full flex-col">
        {groupStrip}
        {content}
        {ownerStrip}
      </div>
    );
  }

  if (orientation === "top") {
    return (
      <div className="flex h-full w-full flex-col">
        {ownerStrip}
        {content}
        {groupStrip}
      </div>
    );
  }

  if (orientation === "left") {
    return (
      <div className="flex h-full w-full flex-row">
        {ownerStrip}
        {content}
        {groupStrip}
      </div>
    );
  }

  return (
    <div className="flex h-full w-full flex-row">
      {groupStrip}
      {content}
      {ownerStrip}
    </div>
  );
}

function TileContent({
  space,
  orientation,
  mortgaged,
}: {
  space: SpaceDefinition;
  orientation: TileOrientation;
  mortgaged: boolean;
}) {
  const layout = getTileContentLayout(orientation);
  const flexDirection = layout.isColumn ? "flex-col" : "flex-row";

  const nameStyle = {
    fontSize: "clamp(0.48rem, 1.5vw, 0.72rem)",
    color: "#1c1a24",
    textShadow: "0 0 1px rgba(255,255,255,0.85)",
    display: "-webkit-box" as const,
    WebkitLineClamp: 3,
    WebkitBoxOrient: "vertical" as const,
    overflow: "hidden" as const,
    wordBreak: "break-word" as const,
  };

  return (
    <div className="relative h-full w-full">
      {/* Printed text layer — sits on the board under pawns */}
      <div
        className={`absolute inset-0 z-0 flex ${flexDirection} ${layout.textClass} px-0.5 text-center`}
        style={{ transform: `rotate(${layout.textRotation}deg)` }}
      >
        <div className="flex max-w-full flex-col items-center gap-0.5">
          <span className="board-tile-text max-w-full font-black leading-[1.05]" style={nameStyle}>
            {formatTileName(space.name)}
          </span>

          {space.price ? (
            <span
              className="board-tile-text font-bold"
              style={{
                fontSize: "clamp(0.42rem, 1.2vw, 0.58rem)",
                color: "#1c1a24",
              }}
            >
              ${space.price}
            </span>
          ) : null}

          {mortgaged ? (
            <span
              className="board-tile-text font-black italic"
              style={{ fontSize: "clamp(0.38rem, 1.05vw, 0.52rem)" }}
            >
              MORT.
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function BoardTile({
  space,
  orientation,
  ownerColor,
  buildingLevel,
  mortgaged,
  occupants,
  highlighted,
  pending,
  freeParkingPot = 0,
}: BoardTileProps) {
  const isCorner = orientation === "corner";

  const ringClasses = highlighted
    ? "ring-4 ring-gold ring-offset-1 ring-offset-paper"
    : pending
      ? "ring-4 ring-violet ring-offset-1 ring-offset-paper animate-pulse"
      : "";

  if (isCorner) {
    const cornerContent = () => {
      switch (space.kind) {
        case "go":
          return <PaydayCorner />;
        case "jail":
          return <AuditCorner />;
        case "free_parking":
          return <VaultCorner jackpot={freeParkingPot} />;
        case "go_to_jail":
          return <GoToJailCorner />;
        default:
          return (
            <div className="flex h-full w-full items-center justify-center bg-paper">
              <span className="text-[0.55rem] font-bold">{space.name}</span>
            </div>
          );
      }
    };

    return (
      <div
        className={`relative h-full w-full overflow-hidden border-2 border-ink shadow-hard-sm transition ${ringClasses}`}
        title={space.name}
      >
        {cornerContent()}
        {occupants.length > 0 ? (
          <PawnStack occupants={occupants} orientation="corner" />
        ) : null}
      </div>
    );
  }

  const groupColor = stripColor(space);

  return (
    <div
      className={`relative h-full w-full overflow-hidden border-2 border-ink transition ${mortgaged ? "opacity-60 grayscale-25" : ""} ${ringClasses}`}
      style={{ backgroundColor: "#FFFCF3" }}
      title={space.name}
    >
      <TileBody
        space={space}
        orientation={orientation}
        groupColor={groupColor}
        ownerColor={ownerColor}
        buildingLevel={buildingLevel}
      >
        <TileContent
          space={space}
          orientation={orientation}
          mortgaged={mortgaged}
        />
      </TileBody>

      {occupants.length > 0 ? (
        <PawnStack occupants={occupants} orientation={orientation} />
      ) : null}
    </div>
  );
}
