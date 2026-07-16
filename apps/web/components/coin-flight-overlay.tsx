"use client";

import {
  moneyAnchorId,
  moneyNameAnchorId,
  type CoinFlightPlan,
} from "@repo/engine/coin-flights";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";

interface CoinFlightOverlayProps {
  flights: CoinFlightPlan[];
  containerRef: React.RefObject<HTMLElement | null>;
  onFlightDone: (id: string) => void;
}

interface ResolvedFlight extends CoinFlightPlan {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
}

function readAnchor(
  id: string,
  container: HTMLElement,
): { x: number; y: number } | null {
  const el = document.getElementById(id);
  if (!el) {
    return null;
  }
  const c = container.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  return {
    x: r.left + r.width / 2 - c.left,
    y: r.top + r.height / 2 - c.top,
  };
}

/**
 * Flies coins from payer stack → receiver name (or bank label).
 */
export function CoinFlightOverlay({
  flights,
  containerRef,
  onFlightDone,
}: CoinFlightOverlayProps) {
  const [resolved, setResolved] = useState<ResolvedFlight[]>([]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || flights.length === 0) {
      setResolved([]);
      return;
    }

    const next: ResolvedFlight[] = [];
    for (const flight of flights) {
      const from = readAnchor(moneyAnchorId(flight.from), container);
      const to = readAnchor(moneyNameAnchorId(flight.to), container);
      if (!from || !to) {
        onFlightDone(flight.id);
        continue;
      }
      next.push({
        ...flight,
        fromX: from.x,
        fromY: from.y,
        toX: to.x,
        toY: to.y,
      });
    }
    setResolved(next);
  }, [flights, containerRef, onFlightDone]);

  return (
    <div className="pointer-events-none absolute inset-0 z-50 overflow-visible">
      <AnimatePresence>
        {resolved.map((flight) => {
          const midX =
            (flight.fromX + flight.toX) / 2 + flight.arcOffset * 18;
          const midY =
            Math.min(flight.fromY, flight.toY) -
            36 -
            Math.abs(flight.arcOffset) * 8;

          return (
            <motion.div
              key={flight.id}
              className="absolute will-change-transform"
              initial={{
                x: flight.fromX - 10,
                y: flight.fromY - 10,
                opacity: 1,
                scale: 0.9,
              }}
              animate={{
                x: [flight.fromX - 10, midX - 10, flight.toX - 10],
                y: [flight.fromY - 10, midY - 10, flight.toY - 10],
                opacity: [1, 1, 1, 0],
                scale: [1, 1.25, 1.1, 0.85],
              }}
              transition={{
                duration: 0.42,
                delay: flight.delayMs / 1000,
                ease: "easeOut",
                times: [0, 0.4, 0.8, 1],
              }}
              onAnimationComplete={() => onFlightDone(flight.id)}
            >
              <div className="relative drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]">
                <CoinGlyph />
                <CoinGlyph className="absolute top-0 left-3" />
                <CoinGlyph className="absolute top-2 left-1.5" />
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

function CoinGlyph({ className = "" }: { className?: string }) {
  return (
    <span
      className={`block h-5 w-5 rounded-full border-2 border-amber-900/60 bg-gradient-to-b from-amber-200 via-amber-400 to-amber-600 shadow-md ${className}`}
      aria-hidden
    />
  );
}

export function CoinStack({
  id,
  amount,
  compact = false,
  infinite = false,
}: {
  id: string;
  amount?: number;
  compact?: boolean;
  infinite?: boolean;
}) {
  return (
    <div
      id={id}
      className="flex shrink-0 items-center gap-1.5"
      title={infinite ? "Bank funds" : `$${amount ?? 0}`}
    >
      <span className="relative inline-flex h-5 w-5 items-center justify-center">
        <span className="absolute top-1 left-0 h-3.5 w-3.5 rounded-full border border-amber-800/40 bg-amber-400" />
        <span className="absolute top-0.5 left-1 h-3.5 w-3.5 rounded-full border border-amber-800/40 bg-amber-300" />
        <span className="absolute top-0 right-0 h-3.5 w-3.5 rounded-full border border-amber-800/50 bg-gradient-to-b from-amber-200 to-amber-500" />
      </span>
      <span
        className={`font-semibold tabular-nums text-emerald-100/90 ${
          compact ? "text-xs" : "text-sm"
        }`}
      >
        {infinite ? "∞" : `$${amount ?? 0}`}
      </span>
    </div>
  );
}
