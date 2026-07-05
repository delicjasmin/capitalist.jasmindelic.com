"use client";

import { BOARD_SPACES } from "@repo/shared";
import type { GameAction, GameState } from "@repo/types";
import { useState } from "react";

const DEV_TOOLS_ENABLED =
  process.env.NEXT_PUBLIC_ALLOW_GAME_DEBUG === "true" ||
  process.env.NODE_ENV === "development";

interface DevLandingPickerProps {
  state: GameState;
  isMyTurn: boolean;
  isActionPending: boolean;
  dispatchAction: (action: GameAction) => Promise<void>;
}

export function DevLandingPicker({
  state,
  isMyTurn,
  isActionPending,
  dispatchAction,
}: DevLandingPickerProps) {
  const [open, setOpen] = useState(false);
  const [spaceIndex, setSpaceIndex] = useState(0);

  if (!DEV_TOOLS_ENABLED) {
    return null;
  }

  if (state.phase !== "roll" && state.phase !== "turn_end") {
    return null;
  }

  if (!isMyTurn) {
    return null;
  }

  const selectedSpace = BOARD_SPACES.find((space) => space.index === spaceIndex);

  return (
    <div className="rounded-2xl border border-dashed border-violet-400/40 bg-violet-950/30 p-4">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between text-left text-sm font-semibold text-violet-100"
      >
        <span>Dev: land on space</span>
        <span className="text-xs font-normal text-violet-200/70">
          {open ? "Hide" : "Show"}
        </span>
      </button>

      {open ? (
        <div className="mt-3 space-y-3">
          <p className="text-xs text-violet-200/70">
            Teleport to a board space and resolve landing (dev only). Does not
            simulate a dice roll or passing GO salary.
          </p>
          <label className="block text-xs text-violet-100">
            Target space
            <select
              value={spaceIndex}
              onChange={(event) => setSpaceIndex(Number(event.target.value))}
              className="mt-1 w-full rounded-lg border border-violet-400/30 bg-violet-950/50 px-3 py-2 text-sm text-violet-50"
            >
              {BOARD_SPACES.map((space) => (
                <option key={space.id} value={space.index}>
                  {space.index}. {space.name} ({space.kind})
                </option>
              ))}
            </select>
          </label>
          {selectedSpace ? (
            <p className="text-xs text-violet-200/60">
              Lands on {selectedSpace.name} — triggers normal{" "}
              {selectedSpace.kind.replaceAll("_", " ")} rules.
            </p>
          ) : null}
          <button
            type="button"
            disabled={isActionPending}
            onClick={() =>
              void dispatchAction({
                type: "debug_land_on",
                spaceIndex,
              })
            }
            className="rounded-lg bg-violet-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-violet-400 disabled:opacity-60"
          >
            Land on {selectedSpace?.name ?? `space ${spaceIndex}`}
          </button>
        </div>
      ) : null}
    </div>
  );
}

export { DEV_TOOLS_ENABLED };
