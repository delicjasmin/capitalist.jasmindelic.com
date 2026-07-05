"use client";

import { describeTurnEvent } from "@/lib/turn-event";
import type { GameState } from "@repo/types";

interface TurnEventDisplayProps {
  state: GameState;
  playerNames: Map<string, string>;
  sessionUserId?: string;
  variant: "board" | "compact";
}

export function TurnEventDisplay({
  state,
  playerNames,
  sessionUserId,
  variant,
}: TurnEventDisplayProps) {
  const event = describeTurnEvent(state, playerNames, sessionUserId);

  if (variant === "board") {
    return (
      <div className="border-ink/20 bg-paper/80 mb-1 w-full max-w-[280px] rounded-lg border px-3 py-2 text-center shadow-sm">
        <p
          className="text-ink font-semibold leading-snug"
          style={{ fontSize: "clamp(0.45rem, 1.1vw, 0.7rem)" }}
        >
          {event.headline}
        </p>
        {event.detail ? (
          <p
            className="text-ink-soft mt-1 line-clamp-3 leading-snug"
            style={{ fontSize: "clamp(0.38rem, 0.95vw, 0.58rem)" }}
          >
            {event.detail}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="sm:hidden">
      <p className="text-sm font-medium text-emerald-50">{event.headline}</p>
      {event.detail ? (
        <p className="mt-0.5 line-clamp-2 text-xs text-emerald-200/70">
          {event.detail}
        </p>
      ) : null}
    </div>
  );
}
