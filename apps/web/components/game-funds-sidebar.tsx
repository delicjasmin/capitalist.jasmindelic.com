"use client";

import { CoinStack } from "@/components/coin-flight-overlay";
import { moneyAnchorId, moneyNameAnchorId } from "@repo/engine/coin-flights";
import type { HistoryEntry } from "@repo/engine/game-history";
import { getLoanBalance } from "@repo/engine/loan";
import { BOARD_SPACES, paydaySalary } from "@repo/shared";
import type { GameAction, GameState } from "@repo/types";
import {
  ArrowRightLeft,
  Banknote,
  ChevronDown,
  Home,
  Hotel,
  Landmark,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { getPlayerColor, GROUP_COLORS } from "./game-board/board-layout";
import { PlayerPawn } from "./game-board/player-pawn";
import {
  COLOR_GROUP_ORDER,
  PropertyManagementPanel,
} from "./property-management";

interface GameFundsSidebarProps {
  state: GameState;
  sessionUserId: string;
  playerNames: Map<string, string>;
  playerSeats: Map<string, number>;
  currentTurnPlayerId: string | null;
  history: HistoryEntry[];
  isActionPending: boolean;
  canManageOwnProperties: boolean;
  allowBuilding: boolean;
  onOpenLoan: () => void;
  dispatchAction: (action: GameAction) => Promise<void>;
}

export function GameFundsSidebar({
  state,
  sessionUserId,
  playerNames,
  playerSeats,
  currentTurnPlayerId,
  history,
  isActionPending,
  canManageOwnProperties,
  allowBuilding,
  onOpenLoan,
  dispatchAction,
}: GameFundsSidebarProps) {
  const [historyOpen, setHistoryOpen] = useState(true);
  const historyListRef = useRef<HTMLUListElement>(null);
  const canDraftTrade =
    sessionUserId === currentTurnPlayerId &&
    (state.phase === "roll" || state.phase === "turn_end") &&
    !state.pendingTrade &&
    !state.players.find((p) => p.playerId === sessionUserId)?.bankrupt;

  useEffect(() => {
    const list = historyListRef.current;
    if (!list || !historyOpen) {
      return;
    }
    list.scrollTop = list.scrollHeight;
  }, [history, historyOpen]);

  return (
    <div className="space-y-3">
      <section className="rounded-2xl border border-emerald-400/20 bg-emerald-950/50 p-4">
        <button
          type="button"
          onClick={() => setHistoryOpen((open) => !open)}
          className="flex w-full items-center justify-between gap-2 text-left"
        >
          <h2 className="text-sm font-semibold text-white">History</h2>
          <ChevronDown
            className={`h-4 w-4 text-emerald-300/70 transition-transform ${
              historyOpen ? "rotate-180" : ""
            }`}
          />
        </button>
        {historyOpen ? (
          <ul
            ref={historyListRef}
            className="mt-3 max-h-48 space-y-1.5 overflow-y-auto overscroll-contain pr-1"
          >
            {history.length === 0 ? (
              <li className="text-xs text-emerald-200/50">No events yet.</li>
            ) : (
              history.map((entry) => (
                <li
                  key={entry.id}
                  className="rounded-md bg-emerald-900/40 px-2 py-1.5 text-xs leading-snug text-emerald-100/85"
                >
                  {entry.text}
                </li>
              ))
            )}
          </ul>
        ) : (
          <p className="mt-1 text-xs text-emerald-200/50">
            {history.length
              ? `${history.length} event${history.length === 1 ? "" : "s"}`
              : "Catch up on what you missed"}
          </p>
        )}
      </section>

      <section className="rounded-2xl border border-emerald-400/20 bg-emerald-950/50 p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Landmark className="h-4 w-4 shrink-0 text-amber-300" />
            <h2
              id={moneyNameAnchorId({ kind: "bank" })}
              className="text-sm font-semibold text-white"
            >
              Bank
            </h2>
          </div>
          <CoinStack id={moneyAnchorId({ kind: "bank" })} infinite />
        </div>
        <div className="mt-3 flex items-center gap-4 text-emerald-100">
          <span
            className="inline-flex items-center gap-1.5 text-sm font-semibold tabular-nums"
            title="Houses remaining"
          >
            <Home className="h-4 w-4 text-emerald-300" />
            {state.houseSupply}
          </span>
          <span
            className="inline-flex items-center gap-1.5 text-sm font-semibold tabular-nums"
            title="Hotels remaining"
          >
            <Hotel className="h-4 w-4 text-amber-300" />
            {state.hotelSupply}
          </span>
        </div>
      </section>

      <section className="rounded-2xl border border-emerald-400/20 bg-emerald-950/50 p-4">
        <h2 className="text-sm font-semibold text-white">Players</h2>
        <ul className="mt-3 space-y-2">
          {state.players.map((player) => {
            const name = playerNames.get(player.playerId) ?? "Unknown";
            const seat = playerSeats.get(player.playerId) ?? player.seat;
            const color = getPlayerColor(seat);
            const isCurrent = player.playerId === currentTurnPlayerId;
            const isSelf = player.playerId === sessionUserId;

            return (
              <PlayerCollapsible
                key={player.playerId}
                playerId={player.playerId}
                name={name}
                color={color}
                cash={player.cash}
                bankrupt={player.bankrupt}
                isCurrent={isCurrent}
                isSelf={isSelf}
                defaultExpanded={isSelf}
                state={state}
                inJail={player.playerId in state.jail}
                canManage={isSelf && canManageOwnProperties}
                canOfferTrade={canDraftTrade && !isSelf && !player.bankrupt}
                allowBuilding={allowBuilding}
                onOpenLoan={onOpenLoan}
                isActionPending={isActionPending}
                dispatchAction={dispatchAction}
              />
            );
          })}
        </ul>
      </section>
    </div>
  );
}

function PlayerCollapsible({
  playerId,
  name,
  color,
  cash,
  bankrupt,
  isCurrent,
  isSelf,
  defaultExpanded,
  state,
  inJail,
  canManage,
  canOfferTrade,
  allowBuilding,
  onOpenLoan,
  isActionPending,
  dispatchAction,
}: {
  playerId: string;
  name: string;
  color: string;
  cash: number;
  bankrupt: boolean;
  isCurrent: boolean;
  isSelf: boolean;
  defaultExpanded: boolean;
  state: GameState;
  inJail: boolean;
  canManage: boolean;
  canOfferTrade: boolean;
  allowBuilding: boolean;
  onOpenLoan: () => void;
  isActionPending: boolean;
  dispatchAction: (action: GameAction) => Promise<void>;
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const loanBalance = getLoanBalance(state, playerId);

  const properties = useMemo(() => {
    return Object.entries(state.ownership)
      .filter(([, ownerId]) => ownerId === playerId)
      .map(([spaceId]) => BOARD_SPACES.find((s) => s.id === spaceId))
      .filter((space): space is NonNullable<typeof space> => space != null)
      .sort((a, b) => {
        const byGroup =
          COLOR_GROUP_ORDER.indexOf(a.group!) -
          COLOR_GROUP_ORDER.indexOf(b.group!);
        return byGroup !== 0 ? byGroup : a.index - b.index;
      });
  }, [state.ownership, playerId]);

  const jailCards = state.auditCards[playerId];

  return (
    <li
      className={`rounded-lg transition-colors ${
        isCurrent ? "bg-emerald-800/60" : "bg-emerald-900/30"
      } ${bankrupt ? "opacity-50" : ""}`}
      style={{
        boxShadow: isCurrent
          ? `0 0 0 1px ${color}60, 0 0 12px ${color}30`
          : undefined,
      }}
    >
      <button
        type="button"
        onClick={() => setExpanded((open) => !open)}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left"
      >
        <div className="flex min-w-0 items-center gap-2">
          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 text-emerald-300/60 transition-transform ${
              expanded ? "rotate-180" : ""
            }`}
          />
          <PlayerPawn color={color} label={name} size="sm" />
          <span
            id={moneyNameAnchorId({ kind: "player", playerId })}
            className="truncate text-sm font-medium text-emerald-50"
          >
            {name}
            {isCurrent ? " · turn" : ""}
          </span>
          {(() => {
            const raise =
              state.players.find((p) => p.playerId === playerId)
                ?.salaryRaisePercent ?? 0;
            if (raise <= 0) {
              return null;
            }
            return (
              <span
                className="shrink-0 rounded bg-amber-500/20 px-1.5 py-0.5 text-[0.6rem] font-semibold text-amber-200"
                title="PAYDAY salary"
              >
                ${paydaySalary(raise)}
              </span>
            );
          })()}
        </div>
        <CoinStack
          id={moneyAnchorId({ kind: "player", playerId })}
          amount={cash}
          compact
        />
      </button>

      {expanded ? (
        <div className="border-t border-emerald-400/10 px-3 pt-2 pb-2.5">
          {bankrupt ? (
            <p className="text-xs text-red-300/80">Bankrupt</p>
          ) : null}
          {inJail ? (
            <p className="text-xs text-amber-200/80">In audit</p>
          ) : null}
          {!isSelf && loanBalance > 0 ? (
            <p className="text-xs text-amber-200/70">Loan ${loanBalance}</p>
          ) : null}
          {jailCards &&
          (jailCards.wildcard > 0 || jailCards.bailout_fund > 0) ? (
            <p className="mt-1 text-xs text-emerald-200/70">
              Cards:{" "}
              {[
                jailCards.wildcard ? `${jailCards.wildcard} Wildcard` : null,
                jailCards.bailout_fund
                  ? `${jailCards.bailout_fund} Bailout`
                  : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          ) : null}

          {isSelf ? (
            <div className="mt-2 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenLoan}
                  className="inline-flex items-center gap-1.5 rounded-md border border-amber-300/35 bg-amber-400/15 px-2.5 py-1.5 text-[0.7rem] font-semibold text-amber-50 transition hover:border-amber-200/50 hover:bg-amber-400/25"
                >
                  <Banknote className="h-3 w-3 shrink-0 text-amber-200" />
                  {loanBalance > 0 ? `Loan · $${loanBalance}` : "Bank loan"}
                </button>
                {loanBalance > 0 ? (
                  <span className="text-[0.65rem] text-amber-200/70">
                    10% interest each PAYDAY
                  </span>
                ) : null}
              </div>
              <PropertyManagementPanel
                state={state}
                sessionUserId={playerId}
                isActionPending={isActionPending || !canManage}
                allowBuilding={allowBuilding && canManage}
                dispatchAction={dispatchAction}
              />
            </div>
          ) : (
            <div className="mt-2 space-y-2.5">
              {canOfferTrade ? (
                <button
                  type="button"
                  onClick={() =>
                    void dispatchAction({
                      type: "draft_trade",
                      toPlayerId: playerId,
                    })
                  }
                  disabled={isActionPending}
                  className="inline-flex items-center gap-1.5 rounded-md border border-sky-300/35 bg-sky-400/15 px-2.5 py-1.5 text-[0.7rem] font-semibold text-sky-50 transition hover:border-sky-200/50 hover:bg-sky-400/25 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ArrowRightLeft className="h-3 w-3 shrink-0 text-sky-200" />
                  Propose trade
                </button>
              ) : null}

              {properties.length === 0 ? (
                <p className="text-xs text-emerald-200/40">No properties</p>
              ) : (
                <div className="flex flex-wrap gap-1">
                  {properties.map((space) => {
                    const groupColor =
                      space.group && space.group in GROUP_COLORS
                        ? GROUP_COLORS[space.group]
                        : "#64748b";
                    return (
                      <span
                        key={space.id}
                        className="rounded px-1.5 py-0.5 text-[0.65rem] font-medium text-white"
                        style={{ backgroundColor: groupColor }}
                        title={space.name}
                      >
                        {space.name.length > 14
                          ? `${space.name.slice(0, 12)}…`
                          : space.name}
                        {state.mortgaged[space.id] ? " (M)" : ""}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      ) : null}
    </li>
  );
}
