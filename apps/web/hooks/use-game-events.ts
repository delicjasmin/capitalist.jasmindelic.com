"use client";

import { playGameEventSound } from "@/lib/game-sounds";
import type { GameEvent, GameState } from "@repo/types";
import { useEffect, useRef, useState } from "react";

export function useGameEvents(state: GameState | null | undefined) {
  const seenEventSeqRef = useRef(0);
  const [activeEvent, setActiveEvent] = useState<GameEvent | null>(null);

  useEffect(() => {
    if (!state?.lastEvent || state.eventSeq <= seenEventSeqRef.current) {
      return;
    }

    seenEventSeqRef.current = state.eventSeq;
    setActiveEvent(state.lastEvent);
    playGameEventSound(state.lastEvent.type);
  }, [state?.eventSeq, state?.lastEvent]);

  useEffect(() => {
    if (!activeEvent) {
      return;
    }

    if (activeEvent.type !== "free_parking_robbery") {
      return;
    }

    const timer = window.setTimeout(() => {
      setActiveEvent((current) =>
        current?.seq === activeEvent.seq ? null : current,
      );
    }, 4000);

    return () => window.clearTimeout(timer);
  }, [activeEvent]);

  return {
    activeEvent,
    clearActiveEvent: () => setActiveEvent(null),
  };
}
