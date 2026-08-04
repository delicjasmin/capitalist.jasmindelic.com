"use client";

import { canMortgage, canUnmortgage } from "@repo/engine/buildings";
import { ownsStreet } from "@repo/engine/properties";
import {
  BOARD_SPACES,
  getPropertyMeta,
  getSpaceById,
  railroadRent,
  UNMORTGAGE_INTEREST,
} from "@repo/shared";
import type {
  GameAction,
  GameState,
  PropertyGroup,
  SpaceKind,
} from "@repo/types";
import { Hotel, Home } from "lucide-react";
import { GROUP_COLORS, GROUP_TEXT_COLORS } from "./game-board/board-layout";

const RENT_LABELS = [
  "Base rent",
  "With 1 house",
  "With 2 houses",
  "With 3 houses",
  "With 4 houses",
  "With hotel",
] as const;

const SPACE_DESCRIPTIONS: Partial<Record<SpaceKind, string>> = {
  payday:
    "Collect salary when you land here or pass by. Landing also starts a GO Grand Prix race.",
  audit_office:
    "If you're being audited, you stay here for up to 3 turns. Just visiting? You can negotiate a salary raise.",
  vault:
    "Open the vault and collect the tax pot. However, there's a small chance a thief can steal some of your cash instead.",
  go_to_audit:
    "Sent straight to The Audit Office for up to 3 turns. You do not pass PAYDAY or collect salary.",
  wildcard: "Draw a Wildcard card.",
  bailout_fund: "Draw a Bailout Fund card.",
};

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

export interface PropertyFinanceActions {
  sessionUserId: string;
  canManage: boolean;
  blockUnmortgage?: boolean;
  isActionPending?: boolean;
  dispatchAction: (action: GameAction) => Promise<void>;
}

export interface PropertyDetailCardProps {
  spaceId: string;
  state: GameState;
  playerNames: Map<string, string>;
  compact?: boolean;
  className?: string;
  /** When set, shows mortgage / unmortgage for the session owner's deeds. */
  financeActions?: PropertyFinanceActions;
}

function mortgageDisabledReason(
  state: GameState,
  playerId: string,
  spaceId: string,
): string {
  const space = getSpaceById(spaceId);
  if (!space?.price) {
    return "Cannot mortgage";
  }
  if (state.mortgaged[spaceId]) {
    return "Already mortgaged";
  }
  if ((state.buildings[spaceId] ?? 0) > 0) {
    return "Sell buildings first";
  }
  if (space.group && space.kind === "property") {
    const groupHasBuildings = BOARD_SPACES.filter(
      (entry) => entry.group === space.group,
    ).some((entry) => (state.buildings[entry.id] ?? 0) > 0);
    if (groupHasBuildings) {
      return "Sell buildings first";
    }
  }
  if (!canMortgage(state, playerId, spaceId)) {
    return "Cannot mortgage";
  }
  return "Cannot mortgage";
}

/**
 * Property info used for board inspect, buy, and auction.
 * Optional financeActions add mortgage / unmortgage for owned deeds.
 */
export function PropertyDetailCard({
  spaceId,
  state,
  playerNames,
  compact = false,
  className = "",
  financeActions,
}: PropertyDetailCardProps) {
  const space = BOARD_SPACES.find((entry) => entry.id === spaceId);
  if (!space) {
    return null;
  }

  const meta = getPropertyMeta(spaceId);
  const ownerId = state.ownership[spaceId];
  const ownerName = ownerId ? (playerNames.get(ownerId) ?? "Player") : null;
  const level = state.buildings[spaceId] ?? 0;
  const isMortgaged = !!state.mortgaged[spaceId];
  const groupColor =
    space.group && space.group in GROUP_COLORS
      ? GROUP_COLORS[space.group]
      : null;
  const textColor =
    space.group && space.group in GROUP_TEXT_COLORS
      ? GROUP_TEXT_COLORS[space.group]
      : "#fff";
  const hasStreet =
    !!ownerId &&
    space.kind === "property" &&
    space.group != null &&
    ownsStreet(state, ownerId, space.group);
  const price = space.price ?? 0;
  const showFinance =
    space.kind === "property" ||
    space.kind === "railroad" ||
    space.kind === "utility";

  const ownedRailroads =
    space.kind === "railroad" && ownerId
      ? countOwnedInGroup(state, ownerId, "railroad")
      : 0;
  const ownedUtilities =
    space.kind === "utility" && ownerId
      ? countOwnedInGroup(state, ownerId, "utility")
      : 0;

  const description = SPACE_DESCRIPTIONS[space.kind];

  const isOwnDeed =
    !!financeActions &&
    ownerId === financeActions.sessionUserId &&
    showFinance &&
    price > 0;
  const canAct = isOwnDeed && financeActions!.canManage;
  const mortgageOk =
    canAct && canMortgage(state, financeActions!.sessionUserId, spaceId);
  const unmortgageOk =
    canAct &&
    !financeActions!.blockUnmortgage &&
    canUnmortgage(state, financeActions!.sessionUserId, spaceId);
  const showMortgageControl = isOwnDeed && !isMortgaged;
  const showUnmortgageControl =
    isOwnDeed && isMortgaged && !financeActions!.blockUnmortgage;
  const mortgageReason = !showMortgageControl
    ? null
    : !financeActions!.canManage
      ? "Only on your turn (before you roll, or at end of turn)"
      : !mortgageOk
        ? mortgageDisabledReason(state, financeActions!.sessionUserId, spaceId)
        : null;
  const unmortgageReason =
    showUnmortgageControl && !unmortgageOk
      ? !financeActions!.canManage
        ? "Only on your turn (before you roll, or at end of turn)"
        : `Need $${unmortgageCost(price)} cash`
      : null;

  return (
    <div
      className={`border-ink/15 text-ink overflow-hidden rounded-xl border-2 bg-[#FFFCF3] shadow-sm ${className}`}
    >
      <div
        className="px-3 py-2.5"
        style={{
          backgroundColor: groupColor ?? "#1c1a24",
          color: groupColor ? textColor : "#FFFCF3",
        }}
      >
        <p className="font-display text-sm font-black tracking-wide uppercase">
          {space.name}
        </p>
        {space.price != null ? (
          <p className="mt-0.5 text-xs font-semibold opacity-90">
            Price ${space.price}
          </p>
        ) : null}
      </div>

      <div className={`space-y-2 ${compact ? "px-3 py-2" : "px-3 py-3"}`}>
        {ownerName ? (
          <p className="text-xs">
            <span className="opacity-60">Owner</span>{" "}
            <span className="font-semibold">{ownerName}</span>
            {isMortgaged ? (
              <span className="ml-1 font-bold text-amber-700">· Mortgaged</span>
            ) : null}
          </p>
        ) : description ? (
          <p className="text-xs opacity-80">{description}</p>
        ) : showFinance ? (
          <p className="text-xs opacity-60">Unowned</p>
        ) : null}

        {level > 0 ? (
          <p className="flex items-center gap-1 text-xs font-medium">
            {level === 5 ? (
              <>
                <Hotel className="h-3.5 w-3.5 text-amber-600" /> Hotel
              </>
            ) : (
              <>
                {Array.from({ length: level }, (_, i) => (
                  <Home key={i} className="h-3 w-3 text-emerald-700" />
                ))}
                {level} house{level === 1 ? "" : "s"}
              </>
            )}
          </p>
        ) : null}

        {meta && space.kind === "property" ? (
          <ul className="space-y-1 text-xs">
            {RENT_LABELS.map((label, index) => {
              const rent = meta.rents[index] ?? 0;
              const active =
                !isMortgaged &&
                ((level === 0 && index === 0) || level === index);
              const display =
                index === 0 && hasStreet && level === 0 ? rent * 2 : rent;
              return (
                <li
                  key={label}
                  className={`flex justify-between gap-2 ${
                    active ? "font-semibold" : "opacity-70"
                  }`}
                >
                  <span>
                    {index === 0 && hasStreet && level === 0
                      ? "With color set"
                      : label}
                  </span>
                  <span className="tabular-nums">${display}</span>
                </li>
              );
            })}
          </ul>
        ) : null}

        {space.kind === "railroad" ? (
          <ul className="space-y-1 text-xs">
            {[1, 2, 3, 4].map((count) => (
              <li
                key={count}
                className={`flex justify-between gap-2 ${
                  ownedRailroads === count ? "font-semibold" : "opacity-70"
                }`}
              >
                <span>
                  {count} freight line{count === 1 ? "" : "s"}
                </span>
                <span className="tabular-nums">${railroadRent(count)}</span>
              </li>
            ))}
          </ul>
        ) : null}

        {space.kind === "utility" ? (
          <ul className="space-y-1 text-xs">
            <li
              className={`flex justify-between gap-2 ${
                ownedUtilities === 1 ? "font-semibold" : "opacity-70"
              }`}
            >
              <span>1 utility</span>
              <span>4× dice</span>
            </li>
            <li
              className={`flex justify-between gap-2 ${
                ownedUtilities >= 2 ? "font-semibold" : "opacity-70"
              }`}
            >
              <span>Both utilities</span>
              <span>10× dice</span>
            </li>
          </ul>
        ) : null}

        {showFinance && price > 0 ? (
          <ul className="border-ink/10 mt-1 space-y-1 border-t pt-2 text-xs">
            {meta && space.kind === "property" ? (
              <>
                <li className="flex justify-between gap-2">
                  <span className="opacity-70">House cost</span>
                  <span className="font-semibold tabular-nums">
                    ${meta.houseCost}
                  </span>
                </li>
                <li className="flex justify-between gap-2">
                  <span className="opacity-70">Hotel cost</span>
                  <span className="font-semibold tabular-nums">
                    ${meta.houseCost} + 4 houses
                  </span>
                </li>
              </>
            ) : null}
            <li className="flex justify-between gap-2">
              <span className="opacity-70">Mortgage value</span>
              <span className="font-semibold tabular-nums">
                ${mortgageValue(price)}
              </span>
            </li>
            <li className="flex justify-between gap-2">
              <span className="opacity-70">Unmortgage cost</span>
              <span className="font-semibold tabular-nums">
                ${unmortgageCost(price)}
              </span>
            </li>
          </ul>
        ) : null}

        {space.kind === "tax" && space.taxAmount != null ? (
          <p className="text-xs font-semibold">Tax ${space.taxAmount}</p>
        ) : null}

        {showMortgageControl || showUnmortgageControl ? (
          <div className="border-ink/10 space-y-1.5 border-t pt-2">
            {showMortgageControl ? (
              <>
                <button
                  type="button"
                  disabled={!mortgageOk || !!financeActions?.isActionPending}
                  onClick={() =>
                    void financeActions?.dispatchAction({
                      type: "mortgage_property",
                      spaceId,
                    })
                  }
                  className="w-full rounded-lg bg-amber-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-amber-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Mortgage (+${mortgageValue(price)})
                </button>
                {mortgageReason ? (
                  <p className="text-[0.65rem] text-amber-800/80">
                    {mortgageReason}
                  </p>
                ) : null}
              </>
            ) : null}
            {showUnmortgageControl ? (
              <>
                <button
                  type="button"
                  disabled={!unmortgageOk || !!financeActions?.isActionPending}
                  onClick={() =>
                    void financeActions?.dispatchAction({
                      type: "unmortgage_property",
                      spaceId,
                    })
                  }
                  className="w-full rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Unmortgage (${unmortgageCost(price)})
                </button>
                {unmortgageReason ? (
                  <p className="text-[0.65rem] text-amber-800/80">
                    {unmortgageReason}
                  </p>
                ) : null}
              </>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
