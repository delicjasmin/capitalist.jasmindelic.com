"use client";

import type { GameState } from "@repo/types";
import { useRef } from "react";

interface FrozenEconomy {
  vaultPot: number;
  cash: Record<string, number>;
}

/**
 * While a pawn is still walking to its landing square, keep showing the
 * pre-landing vault pot and cash so vault collect / theft don't flash early.
 */
export function usePresentationFreeze(
  state: GameState | null | undefined,
  isAnimating: boolean,
): GameState | null | undefined {
  const stableRef = useRef<FrozenEconomy | null>(null);

  if (state && !isAnimating) {
    stableRef.current = {
      vaultPot: state.vaultPot,
      cash: Object.fromEntries(
        state.players.map((player) => [player.playerId, player.cash]),
      ),
    };
  }

  if (!state || !isAnimating || !stableRef.current) {
    return state;
  }

  const frozen = stableRef.current;
  return {
    ...state,
    vaultPot: frozen.vaultPot,
    players: state.players.map((player) => ({
      ...player,
      cash: frozen.cash[player.playerId] ?? player.cash,
    })),
  };
}
