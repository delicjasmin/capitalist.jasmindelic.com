"use client";

import { BOARD_SPACES } from "@repo/shared";
import type { GameState } from "@repo/types";
import { useEffect } from "react";
import { PropertyDetailCard } from "./property-detail-card";

interface PropertyInspectSheetProps {
  spaceId: string | null;
  state: GameState;
  playerNames: Map<string, string>;
  onClose: () => void;
}

/**
 * Desktop: anchored panel. Mobile: bottom sheet.
 * Click-to-open only (no hover-open).
 */
export function PropertyInspectSheet({
  spaceId,
  state,
  playerNames,
  onClose,
}: PropertyInspectSheetProps) {
  const space = spaceId
    ? BOARD_SPACES.find((entry) => entry.id === spaceId)
    : null;

  useEffect(() => {
    if (!spaceId) {
      return;
    }

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [spaceId, onClose]);

  if (!spaceId || !space) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        aria-label="Dismiss property info"
        className="absolute inset-0 z-40 bg-ink/25 md:bg-transparent"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${space.name} details`}
        className="absolute inset-x-0 bottom-0 z-50 max-h-[70%] overflow-y-auto rounded-t-2xl border-2 border-ink bg-[#FFFCF3] p-3 shadow-2xl md:inset-auto md:top-3 md:right-3 md:bottom-auto md:max-h-[min(70%,28rem)] md:w-72 md:rounded-2xl"
      >
        <div className="mb-2 flex items-center justify-between gap-2 md:hidden">
          <p className="text-xs font-semibold tracking-wide text-ink/60 uppercase">
            Property
          </p>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2 py-1 text-xs font-medium text-ink/70 hover:bg-ink/5"
          >
            Close
          </button>
        </div>
        <PropertyDetailCard
          spaceId={spaceId}
          state={state}
          playerNames={playerNames}
        />
        <button
          type="button"
          onClick={onClose}
          className="mt-3 hidden w-full rounded-lg border border-ink/15 py-2 text-xs font-medium text-ink/70 hover:bg-ink/5 md:block"
        >
          Close
        </button>
      </div>
    </>
  );
}
