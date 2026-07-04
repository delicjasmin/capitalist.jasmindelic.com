import type { SpaceDefinition } from "@repo/types";
import {
  BoltIcon,
  ChanceIcon,
  ChestIcon,
  GoIcon,
  GoToJailIcon,
  HouseIcon,
  JailIcon,
  ParkingIcon,
  TaxIcon,
  TrainIcon,
  WaterIcon,
} from "./board-icons";
import { GROUP_COLORS, type TileOrientation } from "./board-layout";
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
}

function SpaceIcon({ space }: { space: SpaceDefinition }) {
  const iconClass = "h-4 w-4 shrink-0 opacity-80";

  if (space.id.startsWith("chance") || space.kind === "chance") {
    return <ChanceIcon className={`${iconClass} text-orange-300`} />;
  }

  if (
    space.id.startsWith("community-chest") ||
    space.kind === "community_chest"
  ) {
    return <ChestIcon className={`${iconClass} text-sky-300`} />;
  }

  switch (space.kind) {
    case "go":
      return <GoIcon className={`${iconClass} text-emerald-300`} />;
    case "jail":
      return <JailIcon className={`${iconClass} text-slate-300`} />;
    case "free_parking":
      return <ParkingIcon className={`${iconClass} text-emerald-300`} />;
    case "go_to_jail":
      return <GoToJailIcon className={`${iconClass} text-red-300`} />;
    case "tax":
      return <TaxIcon className={`${iconClass} text-amber-300`} />;
    case "railroad":
      return <TrainIcon className={`${iconClass} text-slate-200`} />;
    case "utility":
      return space.name.includes("Water") ? (
        <WaterIcon className={`${iconClass} text-sky-300`} />
      ) : (
        <BoltIcon className={`${iconClass} text-yellow-200`} />
      );
    case "property":
      return <HouseIcon className={`${iconClass} text-white/70`} />;
    default:
      return null;
  }
}

function stripColor(space: SpaceDefinition): string | null {
  if (space.group && space.group in GROUP_COLORS) {
    return GROUP_COLORS[space.group];
  }
  return null;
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
}: BoardTileProps) {
  const isCorner = orientation === "corner";
  const color = stripColor(space);
  const shortName = space.name.replace(" Avenue", " Av.").replace(" Place", " Pl.");

  const tileClasses = [
    "relative flex overflow-hidden border border-emerald-950/40 bg-[#F8F4E8] text-slate-900 shadow-sm transition",
    highlighted ? "ring-2 ring-amber-400 ring-offset-1 ring-offset-emerald-900" : "",
    pending ? "ring-2 ring-sky-400 ring-offset-1 ring-offset-emerald-900 animate-pulse" : "",
    mortgaged ? "opacity-70" : "",
    isCorner ? "flex-col items-center justify-center gap-0.5 p-1" : "",
    orientation === "bottom" ? "flex-col items-stretch justify-end min-h-0" : "",
    orientation === "top" ? "flex-col items-stretch justify-start min-h-0" : "",
    orientation === "left" ? "flex-row items-stretch justify-end min-w-0" : "",
    orientation === "right" ? "flex-row items-stretch justify-start min-w-0" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const nameClasses = [
    "leading-tight font-semibold text-slate-800",
    isCorner ? "text-[0.55rem] sm:text-[0.65rem] text-center px-0.5" : "",
    orientation === "bottom" || orientation === "top"
      ? "text-[0.45rem] sm:text-[0.5rem] text-center px-0.5 py-0.5 line-clamp-2"
      : "",
    orientation === "left"
      ? "text-[0.45rem] sm:text-[0.5rem] px-0.5 py-1 [writing-mode:vertical-rl] rotate-180 line-clamp-3 max-h-full"
      : "",
    orientation === "right"
      ? "text-[0.45rem] sm:text-[0.5rem] px-0.5 py-1 [writing-mode:vertical-rl] line-clamp-3 max-h-full"
      : "",
  ]
    .filter(Boolean)
    .join(" ");

  const colorBar =
    color && !isCorner ? (
      <div
        className={`shrink-0 ${
          orientation === "bottom" || orientation === "top"
            ? "h-1.5 w-full"
            : "h-full w-1.5"
        }`}
        style={{ backgroundColor: color }}
      />
    ) : null;

  const priceLabel =
    space.price && !isCorner ? (
      <span className="text-[0.4rem] font-medium text-slate-500 sm:text-[0.45rem]">
        ${space.price}
      </span>
    ) : null;

  return (
    <div className={tileClasses} title={space.name}>
      {ownerColor ? (
        <div
          className="absolute inset-x-0 bottom-0 h-1 opacity-90"
          style={{ backgroundColor: ownerColor }}
        />
      ) : null}

      {orientation === "bottom" || orientation === "left" ? colorBar : null}

      <div
        className={`flex min-h-0 flex-1 flex-col ${
          isCorner ? "items-center justify-center" : "justify-between"
        }`}
      >
        {!isCorner ? (
          <div className="flex items-center justify-center py-0.5">
            <SpaceIcon space={space} />
          </div>
        ) : (
          <SpaceIcon space={space} />
        )}

        <span className={nameClasses}>{isCorner ? space.name : shortName}</span>

        {!isCorner && (orientation === "bottom" || orientation === "top") ? (
          priceLabel
        ) : null}

        {buildingLevel > 0 && !isCorner ? (
          <span className="text-[0.45rem] font-bold text-red-700">
            {buildingLevel === 5 ? "HOTEL" : "●".repeat(buildingLevel)}
          </span>
        ) : null}

        {mortgaged ? (
          <span className="text-[0.4rem] font-semibold text-slate-500">M</span>
        ) : null}
      </div>

      {orientation === "top" || orientation === "right" ? colorBar : null}

      {occupants.length > 0 ? (
        <div
          className={`absolute flex flex-wrap gap-0.5 ${
            isCorner
              ? "bottom-1 left-1/2 -translate-x-1/2"
              : "bottom-0.5 left-1/2 -translate-x-1/2"
          }`}
        >
          {occupants.map((occupant) => (
            <PlayerPawn
              key={occupant.playerId}
              color={occupant.color}
              label={occupant.name}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
