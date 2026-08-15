"use client";

import { CoinStack } from "@/components/coin-flight-overlay";
import { canManageAssets } from "@repo/engine";
import { moneyAnchorId, moneyNameAnchorId } from "@repo/engine/coin-flights";
import type { HistoryEntry } from "@repo/engine/game-history";
import { getLoanBalance } from "@repo/engine/loan";
import { BOARD_SPACES, loanInterestDue, paydaySalary } from "@repo/shared";
import {
  COLOR_GROUP_ORDER,
  type GameAction,
  type GameState,
} from "@repo/types";
import {
  ArrowRightLeft,
  Banknote,
  ChevronDown,
  Home,
  Hotel,
  Landmark,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { BailoutIcon, WildcardIcon } from "./game-board/board-icons";
import { getPlayerColor, GROUP_COLORS } from "./game-board/board-layout";
import { JailBars, PlayerPawn } from "./game-board/player-pawn";
import { PropertyManagementPanel } from "./property-management";

interface GameSidebarProps {
  state: GameState;
  sessionUserId: string;
  playerNames: Map<string, string>;
  playerSeats: Map<string, number>;
  currentTurnPlayerId: string | null;
  history: HistoryEntry[];
  isActionPending: boolean;
  canUseLoan: boolean;
  onOpenLoan: () => void;
  dispatchAction: (action: GameAction) => Promise<void>;
}

export function GameSidebar({
  state,
  sessionUserId,
  playerNames,
  playerSeats,
  currentTurnPlayerId,
  history,
  isActionPending,
  canUseLoan,
  onOpenLoan,
  dispatchAction,
}: GameSidebarProps) {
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

  const sessionLoanBalance = getLoanBalance(state, sessionUserId);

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

        <div className="mt-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-4 text-emerald-100">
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

          <button
            type="button"
            onClick={onOpenLoan}
            disabled={!canUseLoan}
            className="inline-flex items-center gap-1.5 rounded-md border border-amber-300/35 bg-amber-400/15 px-2.5 py-1.5 text-[0.7rem] font-semibold text-amber-50 transition hover:border-amber-200/50 hover:bg-amber-400/25 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-amber-300/35 disabled:hover:bg-amber-400/15"
          >
            <Banknote className="h-3 w-3 shrink-0 text-amber-200" />
            {sessionLoanBalance > 0
              ? `Loan · $${sessionLoanBalance}`
              : "Bank loan"}
          </button>
        </div>
      </section>

      <section className="rounded-2xl border border-emerald-400/20 bg-emerald-950/50 p-4">
        <h2 className="text-sm font-semibold text-white">Players</h2>
        <ul className="mt-3 space-y-2">
          {state.players.map((player) => {
            const name = playerNames.get(player.playerId) ?? "Unknown";
            const seat = playerSeats.get(player.playerId) ?? player.seat;
            const color = getPlayerColor(seat);

            return (
              <PlayerCollapsible
                key={player.playerId}
                playerId={player.playerId}
                sessionUserId={sessionUserId}
                name={name}
                color={color}
                cash={player.cash}
                bankrupt={player.bankrupt}
                isCurrent={player.playerId === currentTurnPlayerId}
                state={state}
                inJail={player.playerId in state.jail}
                canOfferTrade={
                  canDraftTrade &&
                  player.playerId !== sessionUserId &&
                  !player.bankrupt
                }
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
  sessionUserId,
  name,
  color,
  cash,
  bankrupt,
  isCurrent,
  state,
  inJail,
  canOfferTrade,
  isActionPending,
  dispatchAction,
}: {
  playerId: string;
  sessionUserId: string;
  name: string;
  color: string;
  cash: number;
  bankrupt: boolean;
  isCurrent: boolean;
  state: GameState;
  inJail: boolean;
  canOfferTrade: boolean;
  isActionPending: boolean;
  dispatchAction: (action: GameAction) => Promise<void>;
}) {
  const isSelf = playerId === sessionUserId;
  const [expanded, setExpanded] = useState(isSelf);
  const loanBalance = getLoanBalance(state, playerId);
  const canManage = isSelf && canManageAssets(state, playerId);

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

  const holdsWildcardRelease = state.auditReleaseHolder.wildcard === playerId;
  const holdsBailoutRelease =
    state.auditReleaseHolder.bailout_fund === playerId;
  const salaryRaise =
    state.players.find((p) => p.playerId === playerId)?.salaryRaisePercent ?? 0;
  const grossSalary = paydaySalary(salaryRaise);
  const paydayInterest = loanInterestDue(loanBalance);
  const netSalary = Math.max(0, grossSalary - paydayInterest);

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
          <span
            className="relative flex h-6 w-5 shrink-0 items-end justify-center overflow-hidden"
            title={inJail ? `${name} · In audit` : undefined}
          >
            <PlayerPawn color={color} label={name} size="sm" />
            {inJail ? <JailBars /> : null}
          </span>
          <span
            id={moneyNameAnchorId({ kind: "player", playerId })}
            className="min-w-0 truncate text-sm font-medium text-emerald-50"
          >
            {name}
          </span>
          {isCurrent ? (
            <span
              className="shrink-0 rounded-full px-2 py-0.5 text-[0.6rem] font-bold tracking-wide text-emerald-950 uppercase"
              style={{ backgroundColor: color }}
            >
              Turn
            </span>
          ) : null}
        </div>
        <CoinStack
          id={moneyAnchorId({ kind: "player", playerId })}
          amount={cash}
          compact
        />
      </button>

      {expanded ? (
        <div className="space-y-2.5 border-t border-emerald-400/10 px-3 pt-2.5 pb-2.5">
          {bankrupt ? (
            <p className="text-xs text-red-300/80">Bankrupt</p>
          ) : null}

          {!bankrupt ? (
            <div className="flex items-baseline justify-between gap-2 rounded-md border border-amber-400/20 bg-amber-500/10 px-2.5 py-2">
              <span className="text-[0.65rem] font-semibold tracking-wide text-amber-200/80 uppercase">
                PAYDAY
                {paydayInterest > 0 ? (
                  <span className="font-medium tracking-normal text-amber-200/65 normal-case">
                    {" "}
                    (-10% interest)
                  </span>
                ) : null}
              </span>
              <span className="text-sm font-semibold text-amber-50 tabular-nums">
                ${netSalary}
              </span>
            </div>
          ) : null}

          {isSelf ? (
            <>
              {holdsWildcardRelease || holdsBailoutRelease ? (
                <div className="flex flex-wrap gap-1.5">
                  {holdsWildcardRelease ? (
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-orange-400/35 bg-orange-500/15 px-2 py-1 text-[0.65rem] font-semibold text-orange-100">
                      <WildcardIcon className="h-3.5 w-3.5 shrink-0" />
                      Audit release
                    </span>
                  ) : null}
                  {holdsBailoutRelease ? (
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-pink-400/35 bg-pink-500/15 px-2 py-1 text-[0.65rem] font-semibold text-pink-100">
                      <BailoutIcon className="h-3.5 w-3.5 shrink-0" />
                      Audit release
                    </span>
                  ) : null}
                </div>
              ) : null}
              <PropertyManagementPanel
                state={state}
                sessionUserId={playerId}
                isActionPending={isActionPending || !canManage}
                dispatchAction={dispatchAction}
              />
            </>
          ) : (
            <>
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
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-sky-300/35 bg-sky-400/15 px-2.5 py-1.5 text-[0.7rem] font-semibold text-sky-50 transition hover:border-sky-200/50 hover:bg-sky-400/25 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ArrowRightLeft className="h-3 w-3 shrink-0 text-sky-200" />
                  Propose trade
                </button>
              ) : null}

              {holdsWildcardRelease || holdsBailoutRelease ? (
                <div className="flex flex-wrap gap-1.5">
                  {holdsWildcardRelease ? (
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-orange-400/35 bg-orange-500/15 px-2 py-1 text-[0.65rem] font-semibold text-orange-100">
                      <WildcardIcon className="h-3.5 w-3.5 shrink-0" />
                      Audit release
                    </span>
                  ) : null}
                  {holdsBailoutRelease ? (
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-pink-400/35 bg-pink-500/15 px-2 py-1 text-[0.65rem] font-semibold text-pink-100">
                      <BailoutIcon className="h-3.5 w-3.5 shrink-0" />
                      Audit release
                    </span>
                  ) : null}
                </div>
              ) : null}

              {properties.length === 0 ? (
                <p className="text-xs text-emerald-200/40">No properties</p>
              ) : (
                <ul className="divide-y divide-emerald-400/10 overflow-hidden rounded-md border border-emerald-400/15">
                  {properties.map((space) => {
                    const groupColor =
                      space.group && space.group in GROUP_COLORS
                        ? GROUP_COLORS[space.group]
                        : "#64748b";
                    const level = state.buildings[space.id] ?? 0;
                    const mortgaged = Boolean(state.mortgaged[space.id]);

                    return (
                      <li
                        key={space.id}
                        className="flex items-center gap-2 bg-emerald-950/25 px-2 py-1.5"
                      >
                        <span
                          className="h-7 w-1 shrink-0 rounded-full"
                          style={{ backgroundColor: groupColor }}
                          aria-hidden
                        />
                        <span
                          className={`min-w-0 flex-1 truncate text-[0.7rem] font-medium ${
                            mortgaged
                              ? "text-emerald-200/45 line-through"
                              : "text-emerald-50"
                          }`}
                          title={space.name}
                        >
                          {space.name}
                        </span>
                        {mortgaged ? (
                          <span className="shrink-0 rounded bg-amber-500/20 px-1.5 py-0.5 text-[0.6rem] font-semibold text-amber-200">
                            Mortgaged
                          </span>
                        ) : level === 5 ? (
                          <span className="inline-flex shrink-0 items-center gap-0.5 text-amber-300">
                            <Hotel className="h-3 w-3" />
                          </span>
                        ) : level > 0 ? (
                          <span className="inline-flex shrink-0 items-center gap-px text-emerald-300">
                            {Array.from({ length: level }, (_, index) => (
                              <Home key={index} className="h-2.5 w-2.5" />
                            ))}
                          </span>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}
        </div>
      ) : null}
    </li>
  );
}
