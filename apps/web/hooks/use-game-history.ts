"use client";

import {
  appendHistory,
  historyEntriesFromDiff,
  snapshotForHistory,
  type HistoryEntry,
  type HistorySnapshot,
} from "@repo/engine/game-history";
import type { GameState } from "@repo/types";
import { useEffect, useRef, useState } from "react";

export function useGameHistory(
  state: GameState | null | undefined,
  playerNames: Map<string, string>,
) {
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const prevRef = useRef<HistorySnapshot | null>(null);
  const seqRef = useRef(0);
  const seededRef = useRef(false);

  useEffect(() => {
    if (!state) {
      return;
    }

    if (!seededRef.current) {
      seededRef.current = true;
      prevRef.current = snapshotForHistory(state);
      return;
    }

    const prev = prevRef.current;
    if (!prev) {
      prevRef.current = snapshotForHistory(state);
      return;
    }

    const additions = historyEntriesFromDiff(
      prev,
      state,
      playerNames,
      seqRef.current++,
    );
    if (additions.length > 0) {
      setHistory((existing) => appendHistory(existing, additions));
    }
    prevRef.current = snapshotForHistory(state);
  }, [state, playerNames]);

  return history;
}
