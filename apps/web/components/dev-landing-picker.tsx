"use client";

import { BOARD_SIZE, BOARD_SPACES } from "@repo/shared";
import type { GameAction, GameState } from "@repo/types";
import { useMemo, useState } from "react";

const DEV_TOOLS_ENABLED =
  process.env.NEXT_PUBLIC_ALLOW_GAME_DEBUG === "true" ||
  process.env.NODE_ENV === "development";

interface DevLandingPickerProps {
  state: GameState;
  isMyTurn: boolean;
  isActionPending: boolean;
  dispatchAction: (action: GameAction) => Promise<void>;
}

/** Prefer non-doubles when several pairs sum to `total`. */
function diceForTotal(total: number): [number, number] | null {
  if (total < 2 || total > 12) {
    return null;
  }

  for (let die1 = 1; die1 <= 6; die1 += 1) {
    const die2 = total - die1;
    if (die2 >= 1 && die2 <= 6 && die1 !== die2) {
      return [die1, die2];
    }
  }

  const half = total / 2;
  if (Number.isInteger(half) && half >= 1 && half <= 6) {
    return [half, half];
  }

  return null;
}

function forwardDistance(from: number, to: number): number {
  return (to - from + BOARD_SIZE) % BOARD_SIZE;
}

export function DevLandingPicker({
  state,
  isMyTurn,
  isActionPending,
  dispatchAction,
}: DevLandingPickerProps) {
  const [open, setOpen] = useState(false);
  const [die1, setDie1] = useState(1);
  const [die2, setDie2] = useState(1);
  const [teleportIndex, setTeleportIndex] = useState(0);

  const me = state.players.find(
    (player) =>
      player.playerId === state.players[state.currentTurnIndex]?.playerId,
  );
  const position = me?.position ?? 0;
  const steps = die1 + die2;
  const landingIndex = (position + steps) % BOARD_SIZE;
  const landingSpace = BOARD_SPACES.find((space) => space.index === landingIndex);
  const canRoll = state.phase === "roll" || state.phase === "jail_decision";

  const reachableByDice = useMemo(() => {
    return BOARD_SPACES.filter((space) => {
      const distance = forwardDistance(position, space.index);
      return distance >= 2 && distance <= 12;
    });
  }, [position]);

  if (!DEV_TOOLS_ENABLED) {
    return null;
  }

  if (
    state.phase !== "roll" &&
    state.phase !== "turn_end" &&
    state.phase !== "jail_decision"
  ) {
    return null;
  }

  if (!isMyTurn) {
    return null;
  }

  const selectedTeleport = BOARD_SPACES.find(
    (space) => space.index === teleportIndex,
  );

  return (
    <div className="rounded-2xl border border-dashed border-violet-400/40 bg-violet-950/30 p-4">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between text-left text-sm font-semibold text-violet-100"
      >
        <span>Dev tools</span>
        <span className="text-xs font-normal text-violet-200/70">
          {open ? "Hide" : "Show"}
        </span>
      </button>

      {open ? (
        <div className="mt-3 space-y-5">
          <section className="space-y-3">
            <p className="text-xs font-semibold tracking-wide text-violet-100 uppercase">
              Forced dice roll
            </p>
            <p className="text-xs text-violet-200/70">
              Full turn simulation — dice UI, pawn walk, GO salary, landing
              rules. From index {position}.
            </p>

            <div className="grid grid-cols-2 gap-2">
              <label className="block text-xs text-violet-100">
                Die 1
                <input
                  type="number"
                  min={1}
                  max={6}
                  value={die1}
                  onChange={(event) =>
                    setDie1(
                      Math.min(6, Math.max(1, Number(event.target.value) || 1)),
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-violet-400/30 bg-violet-950/50 px-3 py-2 text-sm text-violet-50"
                />
              </label>
              <label className="block text-xs text-violet-100">
                Die 2
                <input
                  type="number"
                  min={1}
                  max={6}
                  value={die2}
                  onChange={(event) =>
                    setDie2(
                      Math.min(6, Math.max(1, Number(event.target.value) || 1)),
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-violet-400/30 bg-violet-950/50 px-3 py-2 text-sm text-violet-50"
                />
              </label>
            </div>

            <label className="block text-xs text-violet-100">
              Or pick a reachable field
              <select
                value={landingIndex}
                onChange={(event) => {
                  const target = Number(event.target.value);
                  const distance = forwardDistance(position, target);
                  const dice = diceForTotal(distance);
                  if (dice) {
                    setDie1(dice[0]);
                    setDie2(dice[1]);
                  }
                }}
                disabled={!canRoll}
                className="mt-1 w-full rounded-lg border border-violet-400/30 bg-violet-950/50 px-3 py-2 text-sm text-violet-50 disabled:opacity-50"
              >
                {reachableByDice.map((space) => {
                  const distance = forwardDistance(position, space.index);
                  return (
                    <option key={space.id} value={space.index}>
                      +{distance} → {space.index}. {space.name}
                    </option>
                  );
                })}
              </select>
            </label>

            <p className="text-xs text-violet-200/60">
              {die1}+{die2}={steps} →{" "}
              {landingSpace
                ? `${landingSpace.index}. ${landingSpace.name} (${landingSpace.kind})`
                : `space ${landingIndex}`}
              {die1 === die2 ? " · doubles" : ""}
            </p>

            <button
              type="button"
              disabled={isActionPending || !canRoll}
              onClick={() =>
                void dispatchAction({
                  type: "debug_roll_dice",
                  die1,
                  die2,
                })
              }
              className="rounded-lg bg-violet-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-violet-400 disabled:opacity-60"
            >
              Roll {die1} + {die2}
            </button>
            {!canRoll ? (
              <p className="text-xs text-violet-200/50">
                End your turn (or finish the current phase) before rolling.
              </p>
            ) : null}
          </section>

          <section className="space-y-3 border-t border-violet-400/20 pt-4">
            <p className="text-xs font-semibold tracking-wide text-violet-100 uppercase">
              Teleport
            </p>
            <p className="text-xs text-violet-200/70">
              Instant land — no dice, no walk, no GO salary.
            </p>
            <label className="block text-xs text-violet-100">
              Target space
              <select
                value={teleportIndex}
                onChange={(event) =>
                  setTeleportIndex(Number(event.target.value))
                }
                className="mt-1 w-full rounded-lg border border-violet-400/30 bg-violet-950/50 px-3 py-2 text-sm text-violet-50"
              >
                {BOARD_SPACES.map((space) => (
                  <option key={space.id} value={space.index}>
                    {space.index}. {space.name} ({space.kind})
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              disabled={isActionPending}
              onClick={() =>
                void dispatchAction({
                  type: "debug_land_on",
                  spaceIndex: teleportIndex,
                })
              }
              className="rounded-lg border border-violet-400/40 bg-violet-950/40 px-4 py-2 text-sm font-semibold text-violet-100 transition hover:bg-violet-900/50 disabled:opacity-60"
            >
              Teleport to {selectedTeleport?.name ?? `space ${teleportIndex}`}
            </button>
          </section>
        </div>
      ) : null}
    </div>
  );
}

export { DEV_TOOLS_ENABLED };
