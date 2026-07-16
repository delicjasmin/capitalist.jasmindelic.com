"use client";

import { estimateMoveAnimationMs } from "@/hooks/use-animated-player-positions";
import {
  planCoinFlights,
  type CoinFlightPlan,
} from "@repo/engine/coin-flights";
import type { GameState } from "@repo/types";
import { useCallback, useEffect, useRef, useState } from "react";

const LANDING_PAYMENT_GAP_MS = 200;

/**
 * Detect cash/vault deltas and enqueue staggered coin flights.
 */
export function useCoinFlights(
  state: GameState | null | undefined,
  isAnimating: boolean,
) {
  const [flights, setFlights] = useState<CoinFlightPlan[]>([]);
  const syncedRef = useRef(false);
  const prevCashRef = useRef<Record<string, number>>({});
  const prevVaultRef = useRef(0);
  const prevPositionsRef = useRef<Record<string, number>>({});
  const prevBuildingsRef = useRef(0);
  const timersRef = useRef<number[]>([]);

  const dismissFlight = useCallback((id: string) => {
    setFlights((current) => current.filter((flight) => flight.id !== id));
  }, []);

  useEffect(() => {
    return () => {
      for (const timer of timersRef.current) {
        window.clearTimeout(timer);
      }
    };
  }, []);

  useEffect(() => {
    if (!state) {
      return;
    }

    const cash: Record<string, number> = {};
    const positions: Record<string, number> = {};
    for (const player of state.players) {
      cash[player.playerId] = player.cash;
      positions[player.playerId] = player.position;
    }
    const buildingsTotal = Object.values(state.buildings).reduce(
      (sum: number, level) => sum + level,
      0,
    );

    if (!syncedRef.current) {
      syncedRef.current = true;
      prevCashRef.current = cash;
      prevVaultRef.current = state.vaultPot;
      prevPositionsRef.current = positions;
      prevBuildingsRef.current = buildingsTotal;
      return;
    }

    if (isAnimating) {
      // Hold cash/vault so we still detect the payment when the pawn settles.
      // Sync positions now so we don't re-apply the full walk delay after settle.
      prevPositionsRef.current = positions;
      return;
    }

    const buildingsChanged = buildingsTotal !== prevBuildingsRef.current;
    const cashChanged = state.players.some(
      (player) => prevCashRef.current[player.playerId] !== player.cash,
    );
    const vaultChanged = prevVaultRef.current !== state.vaultPot;

    const planned =
      buildingsChanged || (!cashChanged && !vaultChanged)
        ? []
        : planCoinFlights(
            prevCashRef.current,
            cash,
            prevVaultRef.current,
            state.vaultPot,
            { staggerMs: 90 },
          );

    // Snapshot immediately so rapid state updates don't re-fire the same flight.
    const prevPositions = { ...prevPositionsRef.current };
    prevCashRef.current = cash;
    prevVaultRef.current = state.vaultPot;
    prevPositionsRef.current = positions;
    prevBuildingsRef.current = buildingsTotal;

    if (planned.length > 0) {
      const dice = state.lastDiceRoll;
      const diceSum = dice ? dice[0] + dice[1] : null;
      let landingSettleMs = 0;
      for (const player of state.players) {
        const from = prevPositions[player.playerId];
        if (from !== undefined && from !== player.position) {
          landingSettleMs = Math.max(
            landingSettleMs,
            estimateMoveAnimationMs(from, player.position, diceSum, false),
          );
        }
      }
      // If nobody moved this tick, fire immediately (buy / card settle / etc.).
      const delay =
        landingSettleMs > 0 ? landingSettleMs + LANDING_PAYMENT_GAP_MS : 0;
      const timer = window.setTimeout(() => {
        setFlights((current) => [...current, ...planned]);
      }, delay);
      timersRef.current.push(timer);
    }
  }, [state, isAnimating]);

  return { flights, dismissFlight };
}
