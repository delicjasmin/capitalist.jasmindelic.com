"use client";

import {
  playDiceRollSound,
  playGameEventSound,
  playCashSound,
  playLoseSound,
  playMoveEndSound,
  playMoveSound,
  playSuccessSound,
  playTradeOfferSound,
  playWinSound,
} from "@/lib/game-sounds";
import type { GameEvent, GameEventType, GameState } from "@repo/types";
import { useEffect, useRef, useState } from "react";

const TRANSIENT_EVENT_MS: Partial<Record<GameEventType, number>> = {
  free_parking_robbery: 4000,
  go_race_finished: 3500,
};

export function useGameEvents(
  state: GameState | null | undefined,
  sessionUserId?: string,
) {
  const seenEventSeqRef = useRef(0);
  const syncedInitialSeqRef = useRef(false);
  const [activeEvent, setActiveEvent] = useState<GameEvent | null>(null);

  // Previous-value refs for state-diff sound triggers
  const prevDiceRollRef = useRef<[number, number] | null>(null);
  const prevPendingSpaceRef = useRef<string | null>(null);
  const prevFreeParkingPotRef = useRef<number | null>(null);
  const prevPendingTradeRef = useRef<string | null>(null); // toPlayerId of trade
  const prevOwnershipRef = useRef<Record<string, string>>({});
  const ownershipSyncedRef = useRef(false);
  const prevWinnerRef = useRef<string | null>(null);
  const prevBankruptRef = useRef<boolean>(false);

  const eventSeq = state?.eventSeq ?? 0;
  const lastEvent = state?.lastEvent ?? null;

  // On first state load, skip replaying the last historical event (reconnect / remount).
  useEffect(() => {
    if (!state || syncedInitialSeqRef.current) {
      return;
    }

    syncedInitialSeqRef.current = true;
    seenEventSeqRef.current = state.eventSeq;
    ownershipSyncedRef.current = true;
    prevOwnershipRef.current = { ...state.ownership };
  }, [state]);

  // React to new server events by seq — ignore lastEvent object reference churn.
  useEffect(() => {
    if (!lastEvent || eventSeq <= seenEventSeqRef.current) {
      return;
    }

    seenEventSeqRef.current = eventSeq;
    setActiveEvent(lastEvent);
    playGameEventSound(lastEvent.type);
  }, [eventSeq, lastEvent]);

  // Dice roll sound
  useEffect(() => {
    if (!state?.lastDiceRoll) return;
    const [a, b] = state.lastDiceRoll;
    const prev = prevDiceRollRef.current;
    if (!prev || prev[0] !== a || prev[1] !== b) {
      prevDiceRollRef.current = state.lastDiceRoll;
      playDiceRollSound();
    }
  }, [state?.lastDiceRoll]);

  // Move sound — when pendingSpaceId becomes non-null
  useEffect(() => {
    const cur = state?.pendingSpaceId ?? null;
    const prev = prevPendingSpaceRef.current;
    if (cur !== null && prev === null) {
      playMoveSound();
    }
    prevPendingSpaceRef.current = cur;
  }, [state?.pendingSpaceId]);

  // Move-end sound — when pendingSpaceId clears
  useEffect(() => {
    const cur = state?.pendingSpaceId ?? null;
    const prev = prevPendingSpaceRef.current;
    if (cur === null && prev !== null) {
      playMoveEndSound();
    }
  }, [state?.pendingSpaceId]);

  // Cash sound — jackpot collected (pot decreases while player cash goes up)
  useEffect(() => {
    const cur = state?.freeParkingPot ?? null;
    const prev = prevFreeParkingPotRef.current;
    if (prev !== null && cur !== null && cur < prev) {
      playCashSound();
    }
    prevFreeParkingPotRef.current = cur;
  }, [state?.freeParkingPot]);

  // Trade-offer sound — new pending trade addressed to session user
  useEffect(() => {
    const trade = state?.pendingTrade ?? null;
    const toId = trade?.toPlayerId ?? null;
    const prev = prevPendingTradeRef.current;
    if (toId && toId !== prev && toId === sessionUserId) {
      playTradeOfferSound();
    }
    prevPendingTradeRef.current = toId;
  }, [state?.pendingTrade, sessionUserId]);

  // Success sound — this player acquired a property
  useEffect(() => {
    if (!sessionUserId || !state) {
      return;
    }

    const prevOwnership = prevOwnershipRef.current;
    const acquired = Object.entries(state.ownership).some(
      ([spaceId, ownerId]) =>
        ownerId === sessionUserId && prevOwnership[spaceId] !== sessionUserId,
    );

    if (acquired) {
      playSuccessSound();
    }

    prevOwnershipRef.current = { ...state.ownership };
  }, [state, sessionUserId]);

  // Win/Lose sound
  useEffect(() => {
    const winnerId = state?.winnerId ?? null;
    const prev = prevWinnerRef.current;
    if (winnerId && winnerId !== prev) {
      prevWinnerRef.current = winnerId;
      if (winnerId === sessionUserId) {
        playWinSound();
      } else {
        // Only play lose for the session user going bankrupt; win for others handled by winnerId
      }
    }
  }, [state?.winnerId, sessionUserId]);

  // Bankrupt / lose sound — when the session user's player goes bankrupt
  useEffect(() => {
    if (!sessionUserId || !state) return;
    const myPlayer = state.players.find((p) => p.playerId === sessionUserId);
    const isBankrupt = myPlayer?.bankrupt ?? false;
    const wasBankrupt = prevBankruptRef.current;
    if (isBankrupt && !wasBankrupt) {
      prevBankruptRef.current = true;
      playLoseSound();
    }
  }, [state, sessionUserId]);

  // Auto-dismiss transient event toasts/sounds UI
  useEffect(() => {
    if (!activeEvent) {
      return;
    }

    const ms = TRANSIENT_EVENT_MS[activeEvent.type];
    if (!ms) {
      return;
    }

    const dismissedSeq = activeEvent.seq;
    const timer = window.setTimeout(() => {
      setActiveEvent((current) =>
        current?.seq === dismissedSeq ? null : current,
      );
    }, ms);

    return () => window.clearTimeout(timer);
  }, [activeEvent?.seq, activeEvent?.type]);

  return {
    activeEvent,
    clearActiveEvent: () => setActiveEvent(null),
  };
}
