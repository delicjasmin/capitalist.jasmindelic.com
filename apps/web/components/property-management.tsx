"use client";

import {
  canBuildHouse,
  canSellHouse,
  getGroupBuildCost,
  getGroupBuildingLevel,
} from "@repo/engine/buildings";
import { ownsStreet } from "@repo/engine/properties";
import { BOARD_SPACES, getPropertyMeta } from "@repo/shared";
import {
  COLOR_GROUP_ORDER,
  type GameAction,
  type GameState,
  type PropertyGroup,
} from "@repo/types";
import { Building2, Home, Hotel, Landmark, Zap } from "lucide-react";
import { GROUP_COLORS } from "./game-board/board-layout";

interface PropertyManagementPanelProps {
  state: GameState;
  sessionUserId: string;
  isActionPending: boolean;
  dispatchAction: (action: GameAction) => Promise<void>;
}

const GROUP_DISPLAY_NAMES: Partial<Record<PropertyGroup, string>> = {
  brown: "Budget Industrial",
  light_blue: "Main Street",
  pink: "Arts District",
  orange: "Midtown",
  red: "Entertainment Strip",
  yellow: "Coastal Developments",
  green: "Uptown Holdings",
  dark_blue: "Elite Estates",
  railroad: "Freight Lines",
  utility: "Utilities",
};

function BuildingIndicator({ level }: { level: number }) {
  if (level <= 0) return null;

  if (level === 5) {
    return (
      <span className="inline-flex items-center gap-0.5 text-amber-300">
        <Hotel className="h-3.5 w-3.5" />
        <span className="text-[0.65rem] font-semibold">Hotel</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-0.5 px-1 py-0.5 text-emerald-300">
      {Array.from({ length: level }, (_, index) => (
        <Home key={index} className="h-3 w-3" />
      ))}
    </span>
  );
}

export function PropertyManagementPanel({
  state,
  sessionUserId,
  isActionPending,
  dispatchAction,
}: PropertyManagementPanelProps) {
  const ownedSpaceIds = Object.entries(state.ownership)
    .filter(([, ownerId]) => ownerId === sessionUserId)
    .map(([spaceId]) => spaceId)
    .sort(
      (a, b) =>
        (BOARD_SPACES.find((space) => space.id === a)?.index ?? 0) -
        (BOARD_SPACES.find((space) => space.id === b)?.index ?? 0),
    );

  if (ownedSpaceIds.length === 0) {
    return <p className="text-xs text-emerald-200/40">No properties yet.</p>;
  }

  const byGroup = new Map<PropertyGroup, string[]>();

  for (const spaceId of ownedSpaceIds) {
    const space = BOARD_SPACES.find((entry) => entry.id === spaceId);
    if (!space?.group) {
      continue;
    }

    const existing = byGroup.get(space.group) ?? [];
    byGroup.set(space.group, [...existing, spaceId]);
  }

  return (
    <div className="space-y-2">
      {COLOR_GROUP_ORDER.map((group) => {
        const spaceIds = byGroup.get(group);
        if (!spaceIds?.length) {
          return null;
        }
        const totalInGroup = BOARD_SPACES.filter(
          (space) => space.group === group,
        ).length;
        const propertyNames = spaceIds
          .map((id) => BOARD_SPACES.find((s) => s.id === id)?.name ?? id)
          .join(", ");

        if (group === "railroad" || group === "utility") {
          return (
            <section
              key={group}
              className="w-full flex-1 items-start gap-2 overflow-hidden rounded-xl border border-emerald-400/15 bg-emerald-950/30 px-3 py-2.5"
            >
              <div className="flex min-w-0 items-center gap-2">
                <span className="shrink-0 text-emerald-300">
                  {group === "railroad" ? (
                    <Landmark className="h-4 w-4 text-emerald-300" />
                  ) : (
                    <Zap className="h-4 w-4 text-emerald-300" />
                  )}
                </span>
                <span className="min-w-0 truncate text-sm font-semibold text-white">
                  {GROUP_DISPLAY_NAMES[group]}
                </span>
                <span className="shrink-0 text-xs text-emerald-200/50 tabular-nums">
                  {spaceIds.length}/{totalInGroup}
                </span>
              </div>
              <div className="mt-1 flex min-w-0 flex-wrap items-center gap-1.5">
                <span className="min-w-0 truncate text-[0.65rem] text-emerald-200/45">
                  {propertyNames}
                </span>
              </div>
            </section>
          );
        }

        const spaceId = spaceIds[0]!;
        const hasStreet = ownsStreet(state, sessionUserId, group);
        const groupLevel = getGroupBuildingLevel(state, group);
        const currentTurnPlayerId =
          state.players[state.currentTurnIndex]?.playerId ?? null;
        const allowBuilding =
          currentTurnPlayerId === sessionUserId &&
          (state.phase === "turn_end" || state.phase === "roll");
        const canBuild =
          allowBuilding && canBuildHouse(state, sessionUserId, spaceId);
        const buildCost = canBuild ? getGroupBuildCost(group) : 0;
        const canSell = canSellHouse(state, sessionUserId, spaceId);
        const sellRefund = canSell
          ? spaceIds.reduce((total, id) => {
              const meta = getPropertyMeta(id);
              return total + Math.floor((meta?.houseCost ?? 0) / 2);
            }, 0)
          : 0;

        return (
          <section
            key={group}
            className="space-y-2 overflow-hidden rounded-xl border border-emerald-400/15 bg-emerald-950/30 px-3 py-2.5"
          >
            <div className="flex min-w-0 items-center gap-2">
              <span
                className="size-3.5 shrink-0 rounded-sm ring-1 ring-white/20"
                style={{ backgroundColor: GROUP_COLORS[group] }}
              />
              <span className="min-w-0 truncate text-sm font-semibold text-white">
                {GROUP_DISPLAY_NAMES[group] ?? group}
              </span>
              <span className="shrink-0 text-xs text-emerald-200/50 tabular-nums">
                {spaceIds.length}/{totalInGroup}
              </span>
            </div>

            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              {hasStreet ? (
                <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[0.65rem] font-medium text-emerald-300">
                  Street
                </span>
              ) : (
                <span className="min-w-0 truncate text-[0.65rem] text-emerald-200/45">
                  {propertyNames}
                </span>
              )}
              {groupLevel != null && groupLevel > 0 ? (
                <BuildingIndicator level={groupLevel} />
              ) : null}
            </div>

            {canBuild || canSell ? (
              <div className="flex items-center justify-between gap-1">
                <div className="flex justify-start">
                  {canSell ? (
                    <button
                      type="button"
                      disabled={isActionPending}
                      onClick={() =>
                        dispatchAction({ type: "sell_house", spaceId })
                      }
                      className="rounded-lg border border-emerald-400/30 bg-emerald-900/40 px-2.5 py-1 text-[0.65rem] font-semibold text-emerald-100 transition hover:bg-emerald-900/60 disabled:opacity-50"
                    >
                      Sell · +${sellRefund}
                    </button>
                  ) : null}
                </div>
                <div className="flex justify-end">
                  {canBuild ? (
                    <button
                      type="button"
                      disabled={isActionPending}
                      onClick={() =>
                        dispatchAction({ type: "build_house", spaceId })
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[0.65rem] font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
                    >
                      <Building2 className="h-3 w-3" />
                      Build · ${buildCost}
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
