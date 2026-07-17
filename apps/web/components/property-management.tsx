"use client";

import {
  canBuildHouse,
  canMortgage,
  canSellHouse,
  canUnmortgage,
  getGroupBuildCost,
  getGroupBuildingLevel,
} from "@repo/engine/buildings";
import { ownsStreet } from "@repo/engine/properties";
import {
  BOARD_SPACES,
  getPropertyMeta,
  UNMORTGAGE_INTEREST,
} from "@repo/shared";
import type { GameAction, GameState, PropertyGroup } from "@repo/types";
import {
  Building2,
  ChevronDown,
  Home,
  Hotel,
  Landmark,
  Zap,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { GROUP_COLORS, GROUP_TEXT_COLORS } from "./game-board/board-layout";

interface PropertyManagementPanelProps {
  state: GameState;
  sessionUserId: string;
  isActionPending: boolean;
  allowBuilding: boolean;
  dispatchAction: (action: GameAction) => Promise<void>;
}

const COLOR_GROUP_ORDER = [
  "brown",
  "light_blue",
  "pink",
  "orange",
  "red",
  "yellow",
  "green",
  "dark_blue",
] as const satisfies readonly PropertyGroup[];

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

const RENT_LABELS = [
  "Base rent",
  "With 1 house",
  "With 2 houses",
  "With 3 houses",
  "With 4 houses",
  "With hotel",
] as const;

function buildingLevelLabel(level: number): string {
  if (level === 0) {
    return "No buildings";
  }

  if (level === 5) {
    return "Hotel";
  }

  return `${level} house${level === 1 ? "" : "s"}`;
}

function mortgageValue(price: number): number {
  return Math.floor(price / 2);
}

function unmortgageCost(price: number): number {
  return Math.ceil(mortgageValue(price) * (1 + UNMORTGAGE_INTEREST));
}

function countOwnedInGroup(
  state: GameState,
  playerId: string,
  group: PropertyGroup,
): number {
  return BOARD_SPACES.filter((space) => space.group === group).filter(
    (space) => state.ownership[space.id] === playerId,
  ).length;
}

function railroadRent(ownedCount: number): number {
  return 25 * ownedCount;
}

function utilityRentDescription(ownedCount: number): string {
  const multiplier = ownedCount >= 2 ? 10 : 4;
  return `${multiplier}× dice roll`;
}

function BuildingIndicator({ level }: { level: number }) {
  if (level === 0) {
    return null;
  }

  if (level === 5) {
    return (
      <span className="inline-flex items-center gap-0.5 text-amber-300">
        <Hotel className="h-3.5 w-3.5" />
        <span className="text-[0.65rem] font-semibold">Hotel</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-0.5 text-emerald-300">
      {Array.from({ length: level }, (_, index) => (
        <Home key={index} className="h-3 w-3" />
      ))}
    </span>
  );
}

function CollapsibleSection({
  title,
  meta,
  actions,
  defaultExpanded = false,
  children,
}: {
  title: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
  defaultExpanded?: boolean;
  children: ReactNode;
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);

  return (
    <section className="overflow-hidden rounded-xl border border-emerald-400/15 bg-emerald-950/30">
      <div className="px-3 py-2.5">
        <button
          type="button"
          onClick={() => setExpanded((open) => !open)}
          className="flex w-full items-start gap-2 text-left"
        >
          <ChevronDown
            className={`mt-0.5 h-4 w-4 shrink-0 text-emerald-300/70 transition-transform ${
              expanded ? "rotate-180" : ""
            }`}
          />
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-2">{title}</div>
            {meta ? (
              <div className="mt-1 flex min-w-0 flex-wrap items-center gap-1.5">
                {meta}
              </div>
            ) : null}
          </div>
        </button>
        {actions ? (
          <div
            className="mt-2 flex flex-wrap justify-end gap-1.5 pl-6"
            onClick={(event) => event.stopPropagation()}
          >
            {actions}
          </div>
        ) : null}
      </div>
      {expanded ? (
        <div className="border-t border-emerald-400/10 px-3 pb-3">
          {children}
        </div>
      ) : null}
    </section>
  );
}

function PropertyCard({
  spaceId,
  state,
  sessionUserId,
  isActionPending,
  dispatchAction,
  groupColor,
  hasStreet,
}: {
  spaceId: string;
  state: GameState;
  sessionUserId: string;
  isActionPending: boolean;
  dispatchAction: (action: GameAction) => Promise<void>;
  groupColor: string | null;
  hasStreet: boolean;
}) {
  const space = BOARD_SPACES.find((entry) => entry.id === spaceId);
  const meta = getPropertyMeta(spaceId);
  const level = state.buildings[spaceId] ?? 0;
  const isMortgaged = !!state.mortgaged[spaceId];
  const canMortgageProp = canMortgage(state, sessionUserId, spaceId);
  const canUnmortgageProp = canUnmortgage(state, sessionUserId, spaceId);
  const [expanded, setExpanded] = useState(false);

  if (!space) {
    return null;
  }

  const isColorProperty = space.kind === "property" && meta;
  const ownedRailroads =
    space.kind === "railroad"
      ? countOwnedInGroup(state, sessionUserId, "railroad")
      : 0;
  const ownedUtilities =
    space.kind === "utility"
      ? countOwnedInGroup(state, sessionUserId, "utility")
      : 0;

  return (
    <div
      className={`flex w-44 shrink-0 flex-col overflow-hidden rounded-xl border shadow-lg ${
        isMortgaged
          ? "border-amber-500/40 bg-emerald-950/30 opacity-80"
          : "border-white/10 bg-[#FFFCF3]"
      }`}
    >
      <button
        type="button"
        onClick={() => setExpanded((open) => !open)}
        className="w-full text-left"
      >
        {groupColor ? (
          <div
            className="flex items-center justify-between gap-1 px-2.5 py-2 text-xs font-bold tracking-wide uppercase"
            style={{
              backgroundColor: groupColor,
              color: space.group ? GROUP_TEXT_COLORS[space.group] : "#fff",
            }}
          >
            <span className="truncate">{space.name}</span>
            <ChevronDown
              className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                expanded ? "rotate-180" : ""
              }`}
            />
          </div>
        ) : (
          <div className="flex items-center justify-between gap-1 bg-emerald-900 px-2.5 py-2 text-xs font-bold tracking-wide text-white uppercase">
            <span className="truncate">{space.name}</span>
            <ChevronDown
              className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                expanded ? "rotate-180" : ""
              }`}
            />
          </div>
        )}
      </button>

      {!expanded ? (
        <div className="space-y-1.5 px-2.5 py-2 text-[0.65rem] text-emerald-950">
          {isColorProperty ? (
            <div className="flex items-center justify-between gap-2">
              <span className="text-emerald-800/70">Rent</span>
              <span className="font-semibold tabular-nums">
                $
                {hasStreet
                  ? meta.rents[0] * 2
                  : (meta.rents[state.buildings[spaceId] ?? 0] ??
                    meta.rents[0])}
              </span>
            </div>
          ) : null}
          <div className="flex items-center justify-between gap-2">
            <span className="text-emerald-800/70">Buildings</span>
            <span className="font-semibold text-emerald-900">
              {buildingLevelLabel(level)}
            </span>
          </div>
          {isMortgaged ? (
            <p className="rounded bg-amber-500/15 px-1.5 py-0.5 text-center text-[0.6rem] font-semibold text-amber-800">
              MORTGAGED
            </p>
          ) : null}
          <div className="flex flex-wrap gap-1 pt-0.5">
            {canMortgageProp ? (
              <button
                type="button"
                disabled={isActionPending}
                onClick={() =>
                  dispatchAction({ type: "mortgage_property", spaceId })
                }
                className="rounded-md bg-amber-600/90 px-2 py-1 text-[0.6rem] font-semibold text-white transition hover:bg-amber-500 disabled:opacity-50"
              >
                Mortgage
              </button>
            ) : null}
            {canUnmortgageProp ? (
              <button
                type="button"
                disabled={isActionPending}
                onClick={() =>
                  dispatchAction({ type: "unmortgage_property", spaceId })
                }
                className="rounded-md bg-emerald-700 px-2 py-1 text-[0.6rem] font-semibold text-white transition hover:bg-emerald-600 disabled:opacity-50"
              >
                Unmortgage
              </button>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col px-3 py-2 text-[0.65rem] leading-snug text-emerald-950">
          {isColorProperty ? (
            <>
              <p className="text-center text-[0.6rem] font-semibold tracking-wider text-emerald-800/70 uppercase">
                Title deed
              </p>
              <div className="mt-1 space-y-0.5 border-t border-emerald-900/10 pt-1">
                {meta.rents.map((rent, index) => {
                  const displayRent =
                    index === 0 && hasStreet ? rent * 2 : rent;
                  const label =
                    index === 0 && hasStreet
                      ? "Set bonus rent"
                      : RENT_LABELS[index];

                  return (
                    <div
                      key={RENT_LABELS[index]}
                      className="flex justify-between gap-2"
                    >
                      <span className="text-emerald-800/80">{label}</span>
                      <span className="font-semibold tabular-nums">
                        ${displayRent}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="mt-2 space-y-0.5 border-t border-emerald-900/10 pt-1">
                <div className="flex justify-between gap-2">
                  <span className="text-emerald-800/80">House cost</span>
                  <span className="font-semibold tabular-nums">
                    ${meta.houseCost} each
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-emerald-800/80">Hotel cost</span>
                  <span className="font-semibold tabular-nums">
                    ${meta.houseCost} + 4 houses
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-emerald-800/80">Purchase price</span>
                  <span className="font-semibold tabular-nums">
                    ${space.price ?? 0}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-emerald-800/80">Mortgage value</span>
                  <span className="font-semibold tabular-nums">
                    ${mortgageValue(space.price ?? 0)}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-emerald-800/80">Unmortgage cost</span>
                  <span className="font-semibold tabular-nums">
                    ${unmortgageCost(space.price ?? 0)}
                  </span>
                </div>
              </div>
              <div className="mt-2 flex items-center justify-between border-t border-emerald-900/10 pt-1.5">
                <span className="text-emerald-800/80">Buildings</span>
                <BuildingIndicator level={level} />
              </div>
            </>
          ) : space.kind === "railroad" ? (
            <>
              <p className="text-center text-[0.6rem] font-semibold tracking-wider text-emerald-800/70 uppercase">
                Freight deed
              </p>
              <div className="mt-1 space-y-0.5">
                {[1, 2, 3, 4].map((count) => (
                  <div key={count} className="flex justify-between gap-2">
                    <span className="text-emerald-800/80">
                      Rent {count} owned
                    </span>
                    <span
                      className={`font-semibold tabular-nums ${
                        ownedRailroads === count ? "text-emerald-700" : ""
                      }`}
                    >
                      ${railroadRent(count)}
                    </span>
                  </div>
                ))}
              </div>
              <div className="mt-2 space-y-0.5 border-t border-emerald-900/10 pt-1">
                <div className="flex justify-between gap-2">
                  <span className="text-emerald-800/80">Purchase price</span>
                  <span className="font-semibold tabular-nums">
                    ${space.price ?? 0}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-emerald-800/80">Mortgage value</span>
                  <span className="font-semibold tabular-nums">
                    ${mortgageValue(space.price ?? 0)}
                  </span>
                </div>
              </div>
            </>
          ) : space.kind === "utility" ? (
            <>
              <p className="text-center text-[0.6rem] font-semibold tracking-wider text-emerald-800/70 uppercase">
                Utility deed
              </p>
              <div className="mt-1 space-y-0.5">
                {[1, 2].map((count) => (
                  <div key={count} className="flex justify-between gap-2">
                    <span className="text-emerald-800/80">
                      Rent {count} owned
                    </span>
                    <span
                      className={`font-semibold ${
                        ownedUtilities === count ? "text-emerald-700" : ""
                      }`}
                    >
                      {utilityRentDescription(count)}
                    </span>
                  </div>
                ))}
              </div>
              <div className="mt-2 space-y-0.5 border-t border-emerald-900/10 pt-1">
                <div className="flex justify-between gap-2">
                  <span className="text-emerald-800/80">Purchase price</span>
                  <span className="font-semibold tabular-nums">
                    ${space.price ?? 0}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-emerald-800/80">Mortgage value</span>
                  <span className="font-semibold tabular-nums">
                    ${mortgageValue(space.price ?? 0)}
                  </span>
                </div>
              </div>
            </>
          ) : null}

          {isMortgaged ? (
            <p className="mt-2 rounded bg-amber-500/15 px-2 py-1 text-center text-[0.65rem] font-semibold text-amber-800">
              MORTGAGED
            </p>
          ) : null}

          <div className="mt-auto flex flex-wrap gap-1 pt-2">
            {canMortgageProp ? (
              <button
                type="button"
                disabled={isActionPending}
                onClick={() =>
                  dispatchAction({ type: "mortgage_property", spaceId })
                }
                className="rounded-md bg-amber-600/90 px-2 py-1 text-[0.65rem] font-semibold text-white transition hover:bg-amber-500 disabled:opacity-50"
              >
                Mortgage (+${mortgageValue(space.price ?? 0)})
              </button>
            ) : null}
            {canUnmortgageProp ? (
              <button
                type="button"
                disabled={isActionPending}
                onClick={() =>
                  dispatchAction({ type: "unmortgage_property", spaceId })
                }
                className="rounded-md bg-emerald-700 px-2 py-1 text-[0.65rem] font-semibold text-white transition hover:bg-emerald-600 disabled:opacity-50"
              >
                Unmortgage (${unmortgageCost(space.price ?? 0)})
              </button>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}

function ColorGroupSection({
  group,
  spaceIds,
  state,
  sessionUserId,
  isActionPending,
  allowBuilding,
  dispatchAction,
}: {
  group: PropertyGroup;
  spaceIds: string[];
  state: GameState;
  sessionUserId: string;
  isActionPending: boolean;
  allowBuilding: boolean;
  dispatchAction: (action: GameAction) => Promise<void>;
}) {
  const groupColor = GROUP_COLORS[group];
  const hasStreet = ownsStreet(state, sessionUserId, group);
  const totalInGroup = BOARD_SPACES.filter(
    (space) => space.group === group,
  ).length;
  const groupLevel = getGroupBuildingLevel(state, group);
  const buildCost = getGroupBuildCost(group);
  const sellRefund = spaceIds.reduce((total, id) => {
    const meta = getPropertyMeta(id);
    return total + Math.floor((meta?.houseCost ?? 0) / 2);
  }, 0);
  const representativeId = spaceIds[0];
  const canBuild =
    allowBuilding &&
    representativeId &&
    hasStreet &&
    canBuildHouse(state, sessionUserId, representativeId);
  const canSell =
    representativeId &&
    hasStreet &&
    canSellHouse(state, sessionUserId, representativeId);
  const levelsUneven =
    hasStreet &&
    spaceIds.some(
      (id) =>
        (state.buildings[id] ?? 0) !== (state.buildings[spaceIds[0]!] ?? 0),
    );

  const groupActions =
    hasStreet && (canBuild || canSell) ? (
      <div className="flex w-full items-center justify-between gap-1">
        <div className="flex justify-start">
          {canSell ? (
            <button
              type="button"
              disabled={isActionPending}
              onClick={() =>
                dispatchAction({
                  type: "sell_house",
                  spaceId: representativeId!,
                })
              }
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/30 bg-emerald-900/40 px-2.5 py-1 text-[0.65rem] font-semibold text-emerald-100 transition hover:bg-emerald-900/60 disabled:opacity-50"
            >
              Sell · +${sellRefund}
            </button>
          ) : null}
        </div>
        <div className="flex justify-end">
          {allowBuilding && canBuild ? (
            <button
              type="button"
              disabled={isActionPending}
              onClick={() =>
                dispatchAction({
                  type: "build_house",
                  spaceId: representativeId!,
                })
              }
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[0.65rem] font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
            >
              <Building2 className="h-3 w-3" />
              Build · ${buildCost}
            </button>
          ) : null}
        </div>
      </div>
    ) : null;

  const propertyNames = spaceIds
    .map((id) => BOARD_SPACES.find((s) => s.id === id)?.name ?? id)
    .join(", ");

  return (
    <CollapsibleSection
      actions={groupActions}
      title={
        <>
          <span
            className="inline-block h-3.5 w-3.5 shrink-0 rounded-sm ring-1 ring-white/20"
            style={{ backgroundColor: groupColor }}
          />
          <span className="min-w-0 truncate text-sm font-semibold text-white">
            {GROUP_DISPLAY_NAMES[group] ?? group}
          </span>
          <span className="shrink-0 text-xs text-emerald-200/50 tabular-nums">
            {spaceIds.length}/{totalInGroup}
          </span>
        </>
      }
      meta={
        <>
          {hasStreet ? (
            <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[0.65rem] font-medium text-emerald-300">
              Street
            </span>
          ) : null}
          {groupLevel !== null && groupLevel > 0 ? (
            <span className="inline-flex items-center gap-1 rounded bg-emerald-900/40 px-1.5 py-0.5">
              <BuildingIndicator level={groupLevel} />
            </span>
          ) : null}
          {!hasStreet ? (
            <span className="min-w-0 truncate text-[0.65rem] text-emerald-200/45">
              {propertyNames}
            </span>
          ) : levelsUneven ? (
            <span className="text-[0.65rem] text-amber-300/90">
              Uneven buildings
            </span>
          ) : null}
        </>
      }
    >
      {levelsUneven ? (
        <p className="mb-2 text-xs text-amber-300/90">
          Buildings must be even across the set — sell down before rebuilding.
        </p>
      ) : null}

      {!hasStreet && spaceIds.length > 1 ? (
        <p className="mb-2 text-xs text-emerald-200/50">
          Own the full color set to build evenly on all properties.
        </p>
      ) : null}

      <div className="flex gap-2 overflow-x-auto pb-1">
        {spaceIds.map((spaceId) => (
          <PropertyCard
            key={spaceId}
            spaceId={spaceId}
            state={state}
            sessionUserId={sessionUserId}
            isActionPending={isActionPending}
            dispatchAction={dispatchAction}
            groupColor={groupColor}
            hasStreet={hasStreet}
          />
        ))}
      </div>
    </CollapsibleSection>
  );
}

function SpecialGroupSection({
  group,
  spaceIds,
  state,
  sessionUserId,
  isActionPending,
  dispatchAction,
  icon,
}: {
  group: "railroad" | "utility";
  spaceIds: string[];
  state: GameState;
  sessionUserId: string;
  isActionPending: boolean;
  dispatchAction: (action: GameAction) => Promise<void>;
  icon: React.ReactNode;
}) {
  const ownedCount = countOwnedInGroup(state, sessionUserId, group);
  const totalInGroup = BOARD_SPACES.filter(
    (space) => space.group === group,
  ).length;

  const propertyNames = spaceIds
    .map((id) => BOARD_SPACES.find((s) => s.id === id)?.name ?? id)
    .join(", ");

  return (
    <CollapsibleSection
      title={
        <>
          <span className="shrink-0 text-emerald-300">{icon}</span>
          <span className="min-w-0 truncate text-sm font-semibold text-white">
            {GROUP_DISPLAY_NAMES[group]}
          </span>
          <span className="shrink-0 text-xs text-emerald-200/50 tabular-nums">
            {ownedCount}/{totalInGroup}
          </span>
        </>
      }
      meta={
        <span className="min-w-0 truncate text-[0.65rem] text-emerald-200/45">
          {propertyNames}
        </span>
      }
    >
      <div className="flex gap-2 overflow-x-auto pb-1">
        {spaceIds.map((spaceId) => (
          <PropertyCard
            key={spaceId}
            spaceId={spaceId}
            state={state}
            sessionUserId={sessionUserId}
            isActionPending={isActionPending}
            dispatchAction={dispatchAction}
            groupColor={GROUP_COLORS[group]}
            hasStreet={false}
          />
        ))}
      </div>
    </CollapsibleSection>
  );
}

export function PropertyManagementPanel({
  state,
  sessionUserId,
  isActionPending,
  allowBuilding,
  dispatchAction,
  embedded = false,
}: PropertyManagementPanelProps & { embedded?: boolean }) {
  const ownedSpaceIds = Object.entries(state.ownership)
    .filter(([, ownerId]) => ownerId === sessionUserId)
    .map(([spaceId]) => spaceId)
    .sort(
      (a, b) =>
        (BOARD_SPACES.find((space) => space.id === a)?.index ?? 0) -
        (BOARD_SPACES.find((space) => space.id === b)?.index ?? 0),
    );

  if (ownedSpaceIds.length === 0) {
    if (embedded) {
      return <p className="text-xs text-emerald-200/40">No properties yet.</p>;
    }
    return (
      <div className="rounded-2xl border border-emerald-400/20 bg-emerald-950/50 p-5">
        <h3 className="text-sm font-semibold text-white">Properties</h3>
        <p className="mt-2 text-xs text-emerald-200/60">
          You don&apos;t own any properties yet.
        </p>
      </div>
    );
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

  const body = (
    <>
      {!embedded ? (
        <p className="mt-1 text-xs text-emerald-200/50">
          Building adds one level to every property in a color set at once.
        </p>
      ) : null}

      <div className={embedded ? "space-y-2" : "mt-4 space-y-2"}>
        {COLOR_GROUP_ORDER.map((group) => {
          const spaceIds = byGroup.get(group);
          if (!spaceIds?.length) {
            return null;
          }

          return (
            <ColorGroupSection
              key={group}
              group={group}
              spaceIds={spaceIds}
              state={state}
              sessionUserId={sessionUserId}
              isActionPending={isActionPending}
              allowBuilding={allowBuilding}
              dispatchAction={dispatchAction}
            />
          );
        })}

        {byGroup.get("railroad")?.length ? (
          <SpecialGroupSection
            group="railroad"
            spaceIds={byGroup.get("railroad")!}
            state={state}
            sessionUserId={sessionUserId}
            isActionPending={isActionPending}
            dispatchAction={dispatchAction}
            icon={<Landmark className="h-4 w-4 text-emerald-300" />}
          />
        ) : null}

        {byGroup.get("utility")?.length ? (
          <SpecialGroupSection
            group="utility"
            spaceIds={byGroup.get("utility")!}
            state={state}
            sessionUserId={sessionUserId}
            isActionPending={isActionPending}
            dispatchAction={dispatchAction}
            icon={<Zap className="h-4 w-4 text-emerald-300" />}
          />
        ) : null}
      </div>
    </>
  );

  if (embedded) {
    return body;
  }

  return (
    <div className="rounded-2xl border border-emerald-400/20 bg-emerald-950/50 p-5">
      <h3 className="text-sm font-semibold text-white">Properties</h3>
      {body}
    </div>
  );
}
