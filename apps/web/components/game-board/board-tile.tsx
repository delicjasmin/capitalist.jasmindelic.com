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
  getInspectChevronRotation,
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
  isTurn?: boolean;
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
  selected?: boolean;
  /** Pulse ring for actionable tiles (e.g. mortgage during debt). */
  actionHint?: boolean;
  onSelect?: () => void;
}

function getBuildingsContainerClass(orientation: TileOrientation): string {
  if (isHorizontalTile(orientation)) {
    return "flex h-full w-full items-center justify-center";
  }
  return "flex h-full w-full flex-col items-center justify-center";
}

function ColorBanner({
  color,
  orientation,
  edge,
  icon,
  buildings,
  showInspectHint,
}: {
  color: string;
  orientation: TileOrientation;
  edge: "inner" | "outer";
  icon?: ReactNode;
  buildings?: ReactNode;
  showInspectHint?: boolean;
}) {
  const isHorizontal = isHorizontalTile(orientation);
  let borderClass: string;

  if (isHorizontal) {
    if (orientation === "bottom") {
      borderClass =
        edge === "inner" ? "border-b border-ink/30" : "border-t border-ink/40";
    } else {
      borderClass =
        edge === "inner" ? "border-t border-ink/30" : "border-b border-ink/40";
    }
  } else if (orientation === "left") {
    borderClass =
      edge === "inner" ? "border-l border-ink/30" : "border-r border-ink/40";
  } else {
    borderClass =
      edge === "inner" ? "border-r border-ink/30" : "border-l border-ink/40";
  }

  return (
    <div
      className={`group/banner relative flex h-full w-full items-center justify-center overflow-hidden ${borderClass}`}
      style={{
        backgroundColor: color,
        backgroundImage:
          "linear-gradient(135deg, rgba(255,255,255,0.18) 0%, transparent 60%)",
      }}
    >
      {buildings ? (
        <div
          className={`${getBuildingsContainerClass(orientation)} min-h-0 min-w-0 px-0.5 py-0.5`}
        >
          {buildings}
        </div>
      ) : null}
      {icon ? (
        <div
          className="flex h-[70%] max-h-5 min-h-0 w-[70%] max-w-5 items-center justify-center [&_svg]:h-full [&_svg]:w-full"
          style={{
            transform: `rotate(${getBannerIconRotation(orientation)}deg)`,
          }}
        >
          {icon}
        </div>
      ) : null}
      {showInspectHint && edge === "inner" ? (
        <span
          className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 transition-opacity group-focus-within/tile:opacity-100 group-hover/tile:opacity-100"
          aria-hidden
        >
          <span
            className="bg-ink/55 flex h-3.5 w-3.5 items-center justify-center rounded-full text-[0.55rem] font-black text-white shadow-sm"
            style={{
              transform: `rotate(${getInspectChevronRotation(orientation)}deg)`,
            }}
          >
            ‹
          </span>
        </span>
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
  const stackClass = isHorizontal
    ? "flex flex-row items-center justify-center gap-px"
    : "flex flex-col items-center justify-center gap-px";

  if (level === 5) {
    return (
      <span
        className="border-ink/70 rounded-sm border px-0.5 py-px leading-none font-black text-white"
        style={{
          backgroundColor: "#DC2626",
          fontSize: compact
            ? "clamp(0.34rem, 0.95vw, 0.46rem)"
            : "clamp(0.42rem, 1.15vw, 0.58rem)",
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
          <rect
            x="3.5"
            y="8"
            width="2"
            height="2"
            fill="#ecfdf5"
            stroke="#1c1a24"
            strokeWidth="0.5"
          />
        </svg>
      ))}
    </div>
  );
}

function PaydayCorner() {
  return (
    <div className="border-gold/50 flex h-full min-h-0 w-full min-w-0 flex-col items-center justify-center gap-0.5 overflow-hidden border-b-4 bg-[#FFFCF3] p-1">
      <PaydayIcon className="h-[42%] max-h-9 w-auto max-w-[55%]" />
      <span
        className="board-tile-text font-display text-ink max-w-full truncate text-center font-black"
        style={{
          fontSize: "clamp(0.5rem, 1.5vw, 0.75rem)",
          letterSpacing: "0.04em",
        }}
      >
        PAYDAY
      </span>
    </div>
  );
}

function AuditCorner() {
  return (
    <div className="border-sky/40 flex h-full min-h-0 w-full min-w-0 flex-col items-center justify-center gap-1 overflow-hidden border-r-4 bg-[#FFFCF3] p-1">
      <AuditIcon className="h-[42%] max-h-9 w-auto max-w-[55%]" />
      <span
        className="board-tile-text font-display text-ink text-center leading-tight font-black"
        style={{ fontSize: "clamp(0.38rem, 1.05vw, 0.58rem)" }}
      >
        The Audit
        <br />
        Office
      </span>
    </div>
  );
}

function VaultCorner() {
  return (
    <div className="border-violet/40 flex h-full min-h-0 w-full min-w-0 flex-col items-center justify-center gap-0.5 overflow-hidden border-t-4 bg-[#FFFCF3] p-1">
      <VaultIcon className="h-[38%] max-h-9 w-auto max-w-[55%]" />
      <span
        className="board-tile-text font-display text-ink text-center font-black"
        style={{ fontSize: "clamp(0.38rem, 1.05vw, 0.58rem)" }}
      >
        The Vault
      </span>
    </div>
  );
}

function GoToJailCorner() {
  return (
    <div className="border-crimson/40 flex h-full min-h-0 w-full min-w-0 flex-col items-center justify-center gap-0.5 overflow-hidden border-l-4 bg-[#FFFCF3] p-1">
      <GoToJailIcon className="h-[45%] max-h-10 w-auto max-w-[55%]" />
      <span
        className="board-tile-text font-display text-crimson text-center leading-tight font-black"
        style={{
          fontSize: "clamp(0.34rem, 0.95vw, 0.52rem)",
          letterSpacing: "0.02em",
        }}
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
    case "wildcard":
      return <WildcardIcon />;
    case "bailout_fund":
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
    space.kind === "wildcard" ||
    space.kind === "bailout_fund" ||
    space.kind === "railroad" ||
    space.kind === "utility" ||
    space.kind === "tax"
  );
}

function stripColor(space: SpaceDefinition): string | null {
  if (space.group && space.group in GROUP_COLORS) {
    return GROUP_COLORS[space.group];
  }
  if (space.kind === "wildcard") {
    return "#F97316";
  }
  if (space.kind === "bailout_fund") {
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
    .replace(" Accounting", "")
    .replace(" Insurance", "")
    .replace(" Shipping", "")
    .replace(" Utility", "")
    .replace(" Plant", "")
    .replace(" Lines", "")
    .replace(" Group", "")
    .toUpperCase();
}

function pawnPlacementClass(orientation: TileOrientation): string {
  switch (orientation) {
    case "bottom":
      return "justify-center items-end";
    case "top":
      return "justify-center items-start";
    case "left":
      return "justify-end items-center";
    case "right":
      return "justify-start items-center";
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
  // Size the pieces against the tile itself: a board can be wider than it is tall.
  const columns = occupants.length > 4 ? 3 : Math.min(occupants.length, 2);
  const rows = Math.ceil(occupants.length / columns);
  const stackWidth = `min(${36 * columns}px, 98cqw, ${(98 * columns) / rows}cqh)`;

  return (
    <div
      className={`@container-size pointer-events-none absolute inset-0 z-20 flex ${
        rows > 1
          ? "bg-paper/80 items-center justify-center"
          : pawnPlacementClass(orientation)
      }`}
    >
      <div
        className="flex flex-wrap justify-center"
        style={{ width: stackWidth }}
      >
        {occupants.map((occupant) => (
          <motion.div
            key={occupant.playerId}
            layoutId={`pawn-${occupant.playerId}`}
            transition={{ type: "tween", duration: 0.22, ease: "easeInOut" }}
            className="flex aspect-square"
            style={{ width: `${100 / columns}%` }}
          >
            <PlayerPawn
              seat={occupant.seat}
              label={occupant.name}
              size="tile"
              isTurn={occupant.isTurn}
            />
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
  showInspectHint,
  children,
}: {
  space: SpaceDefinition;
  orientation: TileOrientation;
  groupColor: string | null;
  ownerColor: string | null;
  buildingLevel: number;
  showInspectHint?: boolean;
  children: ReactNode;
}) {
  const bannerIcon = hasBannerIcon(space) ? (
    <BannerSpaceIcon space={space} />
  ) : null;

  const ownerBuildings =
    ownerColor && buildingLevel > 0 ? (
      <BuildingDots level={buildingLevel} compact orientation={orientation} />
    ) : null;

  const hasGroup = Boolean(groupColor);
  const hasOwner = Boolean(ownerColor);
  const hasBuildings = Boolean(ownerBuildings);
  const innerFrac = hasGroup ? 0.26 : 0;
  const outerFrac = hasOwner ? (hasBuildings ? 0.22 : 0.16) : 0;

  const groupStrip = groupColor ? (
    <ColorBanner
      color={groupColor}
      orientation={orientation}
      edge="inner"
      icon={bannerIcon}
      showInspectHint={showInspectHint}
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
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden p-0.5">
      {children}
    </div>
  );

  if (orientation === "bottom") {
    return (
      <div className="relative h-full w-full overflow-hidden">
        {groupStrip ? (
          <div
            className="absolute inset-x-0 top-0"
            style={{ height: `${innerFrac * 100}%` }}
          >
            {groupStrip}
          </div>
        ) : null}
        {ownerStrip ? (
          <div
            className="absolute inset-x-0 bottom-0"
            style={{ height: `${outerFrac * 100}%` }}
          >
            {ownerStrip}
          </div>
        ) : null}
        <div
          className="absolute inset-x-0"
          style={{
            top: `${innerFrac * 100}%`,
            bottom: `${outerFrac * 100}%`,
          }}
        >
          {content}
        </div>
      </div>
    );
  }

  if (orientation === "top") {
    return (
      <div className="relative h-full w-full overflow-hidden">
        {ownerStrip ? (
          <div
            className="absolute inset-x-0 top-0"
            style={{ height: `${outerFrac * 100}%` }}
          >
            {ownerStrip}
          </div>
        ) : null}
        {groupStrip ? (
          <div
            className="absolute inset-x-0 bottom-0"
            style={{ height: `${innerFrac * 100}%` }}
          >
            {groupStrip}
          </div>
        ) : null}
        <div
          className="absolute inset-x-0"
          style={{
            top: `${outerFrac * 100}%`,
            bottom: `${innerFrac * 100}%`,
          }}
        >
          {content}
        </div>
      </div>
    );
  }

  if (orientation === "left") {
    return (
      <div className="relative h-full w-full overflow-hidden">
        {ownerStrip ? (
          <div
            className="absolute inset-y-0 left-0"
            style={{ width: `${outerFrac * 100}%` }}
          >
            {ownerStrip}
          </div>
        ) : null}
        {groupStrip ? (
          <div
            className="absolute inset-y-0 right-0"
            style={{ width: `${innerFrac * 100}%` }}
          >
            {groupStrip}
          </div>
        ) : null}
        <div
          className="absolute inset-y-0"
          style={{
            left: `${outerFrac * 100}%`,
            right: `${innerFrac * 100}%`,
          }}
        >
          {content}
        </div>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden">
      {groupStrip ? (
        <div
          className="absolute inset-y-0 left-0"
          style={{ width: `${innerFrac * 100}%` }}
        >
          {groupStrip}
        </div>
      ) : null}
      {ownerStrip ? (
        <div
          className="absolute inset-y-0 right-0"
          style={{ width: `${outerFrac * 100}%` }}
        >
          {ownerStrip}
        </div>
      ) : null}
      <div
        className="absolute inset-y-0"
        style={{
          left: `${innerFrac * 100}%`,
          right: `${outerFrac * 100}%`,
        }}
      >
        {content}
      </div>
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
  const isVerticalEdge = orientation === "left" || orientation === "right";
  const textClass =
    space.price != null ? layout.textClass : "justify-center items-center";

  const nameStyle = {
    fontSize: isVerticalEdge
      ? "clamp(0.34rem, 0.95vw, 0.52rem)"
      : "clamp(0.48rem, 1.5vw, 0.72rem)",
    color: "#1c1a24",
    textShadow: "0 0 1px rgba(255,255,255,0.85)",
    display: "-webkit-box" as const,
    WebkitLineClamp: isVerticalEdge ? 4 : 2,
    WebkitBoxOrient: "vertical" as const,
    overflow: "hidden" as const,
    wordBreak: "break-word" as const,
    lineHeight: 1.1,
  };

  const priceStyle = {
    fontSize: isVerticalEdge
      ? "clamp(0.34rem, 0.95vw, 0.5rem)"
      : "clamp(0.42rem, 1.2vw, 0.58rem)",
    color: "#1c1a24",
  };

  return (
    <div className="relative h-full w-full">
      <div
        className={`absolute inset-0 z-0 flex flex-col ${textClass} px-0.5 text-center`}
      >
        <div className="flex max-w-full flex-col items-center gap-0.5">
          <span
            className="board-tile-text max-w-full font-black"
            style={nameStyle}
          >
            {formatTileName(space.name)}
          </span>

          {space.price ? (
            <span className="board-tile-text font-bold" style={priceStyle}>
              ${space.price}
            </span>
          ) : space.taxAmount ? (
            <span className="board-tile-text font-bold" style={priceStyle}>
              ${space.taxAmount}
            </span>
          ) : null}

          {mortgaged ? (
            <span
              className="board-tile-text font-black italic"
              style={{ fontSize: "clamp(0.34rem, 0.95vw, 0.48rem)" }}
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
  selected = false,
  actionHint = false,
  onSelect,
}: BoardTileProps) {
  const isCorner = orientation === "corner";
  const title = occupants.length
    ? `${space.name} · ${occupants.map((player) => player.name).join(", ")}`
    : space.name;

  const ringClasses = selected
    ? "ring-4 ring-sky-400 ring-offset-1 ring-offset-paper"
    : actionHint
      ? "ring-4 ring-amber-500 ring-offset-1 ring-offset-paper animate-pulse"
      : highlighted
        ? "ring-4 ring-gold ring-offset-1 ring-offset-paper"
        : pending
          ? "ring-4 ring-violet ring-offset-1 ring-offset-paper animate-pulse"
          : "";

  if (isCorner) {
    const cornerContent = () => {
      switch (space.kind) {
        case "payday":
          return <PaydayCorner />;
        case "audit_office":
          return <AuditCorner />;
        case "vault":
          return <VaultCorner />;
        case "go_to_audit":
          return <GoToJailCorner />;
        default:
          return (
            <div className="bg-paper flex h-full w-full items-center justify-center">
              <span className="text-[0.55rem] font-bold">{space.name}</span>
            </div>
          );
      }
    };

    const cornerInner = (
      <>
        {cornerContent()}
        {occupants.length > 0 ? (
          <PawnStack occupants={occupants} orientation="corner" />
        ) : null}
      </>
    );

    if (onSelect) {
      return (
        <button
          type="button"
          onClick={onSelect}
          className={`group/tile border-ink relative h-full min-h-0 w-full min-w-0 overflow-hidden border transition ${ringClasses}`}
          title={title}
          aria-label={`View ${title}`}
        >
          {cornerInner}
        </button>
      );
    }

    return (
      <div
        className={`border-ink relative h-full min-h-0 w-full min-w-0 overflow-hidden border transition ${ringClasses}`}
        title={title}
      >
        {cornerInner}
      </div>
    );
  }

  const groupColor = stripColor(space);
  const inspectable = Boolean(onSelect);

  const body = (
    <>
      <TileBody
        space={space}
        orientation={orientation}
        groupColor={groupColor}
        ownerColor={ownerColor}
        buildingLevel={buildingLevel}
        showInspectHint={inspectable && !!groupColor}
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
    </>
  );

  if (onSelect) {
    return (
      <button
        type="button"
        onClick={onSelect}
        className={`group/tile border-ink relative h-full min-h-0 w-full min-w-0 overflow-hidden border text-left transition ${mortgaged ? "opacity-60 grayscale-25" : ""} ${ringClasses}`}
        style={{ backgroundColor: "#FFFCF3" }}
        title={title}
        aria-label={`View ${title}`}
      >
        {body}
      </button>
    );
  }

  return (
    <div
      className={`border-ink relative h-full min-h-0 w-full min-w-0 overflow-hidden border transition ${mortgaged ? "opacity-60 grayscale-25" : ""} ${ringClasses}`}
      style={{ backgroundColor: "#FFFCF3" }}
      title={title}
    >
      {body}
    </div>
  );
}
