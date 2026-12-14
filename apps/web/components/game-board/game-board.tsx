"use client";

import { BOARD_SPACES } from "@repo/shared";
import type { GameState } from "@repo/types";
import type { ReactNode } from "react";
import { TurnEventDisplay } from "../turn-event-display";
import { BoardTile } from "./board-tile";
import { getPlayerColor, getSpaceGridPosition } from "./board-layout";
import { DiceDisplay } from "./dice-display";
import { PlayerPawn } from "./player-pawn";

interface GameBoardProps {
  state: GameState;
  playerNames: Map<string, string>;
  playerSeats: Map<string, number>;
  currentTurnPlayerId: string | null;
  pendingSpaceId: string | null;
  lastDiceRoll: [number, number] | null;
  diceRolling?: boolean;
  currentTurnName?: string | null;
  sessionUserId?: string;
  visualPositions: Map<string, number>;
  className?: string;
  fillHeight?: boolean;
  canRollDice?: boolean;
  onRollDice?: () => void;
  rollDisabled?: boolean;
  selectedSpaceId?: string | null;
  onSelectSpace?: (spaceId: string) => void;
  /** Spaces to pulse (e.g. mortgageable deeds while in debt). */
  actionHintSpaceIds?: ReadonlySet<string>;
  /**
   * Overlay that covers only the turn-number + dice block
   * (between wordmark and vault), without changing board spacing.
   */
  bandOverlay?: ReactNode;
}

function CapitalistWordmark() {
  return (
    <div className="flex flex-col items-center gap-2 [@container(height<29rem)]:hidden">
      <div
        className="border-ink bg-gold flex h-8 w-8 items-center justify-center rounded-full border-2 sm:h-11 sm:w-11"
        style={{ boxShadow: "2px 2px 0 rgba(28,26,36,0.9)" }}
      >
        <span
          className="font-display text-ink font-black"
          style={{ fontSize: "clamp(0.8rem, 2.2vw, 1.3rem)" }}
        >
          $
        </span>
      </div>
      <p
        className="font-display text-ink font-black tracking-[0.12em] uppercase"
        style={{ fontSize: "clamp(0.6rem, 1.6vw, 1rem)" }}
      >
        Capitalist
      </p>
    </div>
  );
}

export function GameBoard({
  state,
  playerNames,
  playerSeats,
  currentTurnPlayerId,
  pendingSpaceId,
  lastDiceRoll,
  diceRolling,
  currentTurnName,
  sessionUserId,
  visualPositions,
  className,
  fillHeight = false,
  canRollDice = false,
  onRollDice,
  rollDisabled = false,
  selectedSpaceId = null,
  onSelectSpace,
  actionHintSpaceIds,
  bandOverlay,
}: GameBoardProps) {
  const ownerColors = new Map<string, string>();

  for (const [spaceId, ownerId] of Object.entries(state.ownership)) {
    const seat = playerSeats.get(ownerId) ?? 0;
    ownerColors.set(spaceId, getPlayerColor(seat));
  }

  const outerClassName = [
    fillHeight
      ? "relative h-full w-full min-h-0"
      : "relative mx-auto w-full max-w-6xl",
    className,
  ]
    .filter(Boolean)
    .join(" ");
  const boardClassName = fillHeight
    ? "border-ink bg-ink mx-auto grid aspect-square h-auto max-h-full w-full max-w-full gap-px overflow-hidden rounded-2xl border-2 p-0.5 [grid-template-columns:repeat(11,minmax(0,1fr))] [grid-template-rows:repeat(11,minmax(0,1fr))]"
    : "border-ink bg-ink grid aspect-square w-full gap-px overflow-hidden rounded-2xl border-2 p-0.5 [grid-template-columns:repeat(11,minmax(0,1fr))] [grid-template-rows:repeat(11,minmax(0,1fr))]";

  return (
    <div className={outerClassName}>
      <div className={boardClassName} role="region" aria-label="Game board">
        {BOARD_SPACES.map((space) => {
          const { col, row, orientation } = getSpaceGridPosition(space.index);
          const occupants = state.players
            .filter((player) => {
              if (player.bankrupt) {
                return false;
              }
              const visual =
                visualPositions.get(player.playerId) ?? player.position;
              return visual === space.index;
            })
            .map((player) => ({
              playerId: player.playerId,
              seat: playerSeats.get(player.playerId) ?? player.seat,
              name: playerNames.get(player.playerId) ?? "Player",
              isTurn: player.playerId === currentTurnPlayerId,
            }));

          return (
            <div
              key={space.id}
              style={{
                gridColumn: col + 1,
                gridRow: row + 1,
              }}
              className="relative min-h-0 min-w-0"
            >
              <div className="absolute inset-0 overflow-hidden">
                <BoardTile
                  space={space}
                  orientation={orientation}
                  ownerColor={ownerColors.get(space.id) ?? null}
                  buildingLevel={state.buildings[space.id] ?? 0}
                  mortgaged={!!state.mortgaged[space.id]}
                  occupants={occupants}
                  highlighted={occupants.some(
                    (o) => o.playerId === currentTurnPlayerId,
                  )}
                  pending={pendingSpaceId === space.id}
                  selected={selectedSpaceId === space.id}
                  actionHint={actionHintSpaceIds?.has(space.id) ?? false}
                  onSelect={
                    onSelectSpace ? () => onSelectSpace(space.id) : undefined
                  }
                />
              </div>
            </div>
          );
        })}

        {/* Fit the legend to the board's actual height, including in fullscreen. */}
        <div className="bg-dot-grid border-ink bg-paper-dim @container-size relative col-start-2 col-end-11 row-start-2 row-end-11 flex flex-col items-center justify-center gap-2 rounded-sm border p-2 text-center sm:gap-3 sm:p-3">
          <div className="hidden w-full justify-center sm:[@container(height>=23rem)]:flex">
            <TurnEventDisplay
              state={state}
              playerNames={playerNames}
              sessionUserId={sessionUserId}
              variant="board"
            />
          </div>

          <CapitalistWordmark />

          {/* Turn + dice — band overlay covers this block only */}
          <div className="relative w-full max-w-50">
            <div
              className={
                bandOverlay ? "pointer-events-none invisible" : undefined
              }
              aria-hidden={bandOverlay ? true : undefined}
            >
              <p
                className="text-ink-soft mb-2 font-medium sm:mb-3"
                style={{ fontSize: "clamp(0.4rem, 1vw, 0.6rem)" }}
              >
                Turn {state.turnNumber}
                {currentTurnName ? ` · ${currentTurnName}` : ""}
              </p>

              <div className="border-ink shadow-hard-sm w-full rounded-xl border-2 bg-white px-4 py-3 sm:px-5 sm:py-3.5 [@container(height<13rem)]:py-0.5">
                <p
                  className="text-ink-soft mb-2 font-semibold tracking-widest uppercase"
                  style={{ fontSize: "clamp(0.3rem, 0.75vw, 0.45rem)" }}
                >
                  Dice
                </p>
                <DiceDisplay
                  roll={lastDiceRoll}
                  rolling={diceRolling}
                  canRoll={canRollDice}
                  onRoll={onRollDice}
                  disabled={rollDisabled}
                />
              </div>
            </div>

            {bandOverlay ? (
              <div className="absolute inset-0 z-20 flex items-stretch justify-center">
                {bandOverlay}
              </div>
            ) : null}
          </div>

          <div className="border-ink bg-violet/15 shadow-hard-sm w-full max-w-40 items-center justify-center gap-2 rounded-xl border-2 px-3 py-2 [@container(height<13rem)]:flex [@container(height<13rem)]:py-0">
            <p
              className="text-violet font-semibold tracking-widest uppercase"
              style={{ fontSize: "clamp(0.28rem, 0.7vw, 0.42rem)" }}
            >
              The Vault
            </p>
            <p
              className="font-display text-ink font-black"
              style={{ fontSize: "clamp(0.9rem, 2.5vw, 1.6rem)" }}
            >
              ${state.vaultPot.toLocaleString()}
            </p>
          </div>

          <div className="flex w-full flex-wrap justify-center gap-1.5 [@container(height<15.5rem)]:hidden sm:[@container(height<19rem)]:hidden">
            {state.players.map((player) => {
              const name = playerNames.get(player.playerId) ?? "?";
              const seat = playerSeats.get(player.playerId) ?? player.seat;
              const color = getPlayerColor(seat);
              const isCurrent = player.playerId === currentTurnPlayerId;

              return (
                <div
                  key={player.playerId}
                  className={`flex max-w-[calc(33.333%-4px)] items-center gap-1 rounded-full border-2 px-1 py-0.5 transition-all sm:px-2 ${
                    player.bankrupt ? "line-through opacity-30" : ""
                  }`}
                  style={{
                    background: isCurrent ? "#ffffff" : "rgba(255,255,255,0.6)",
                    borderColor: isCurrent ? color : "rgba(28,26,36,0.25)",
                    boxShadow: isCurrent ? `2px 2px 0 ${color}` : "none",
                  }}
                >
                  <PlayerPawn seat={seat} size="xs" />
                  <span
                    className="text-ink max-w-20 truncate"
                    style={{ fontSize: "clamp(0.38rem, 0.9vw, 0.6rem)" }}
                  >
                    {name}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
