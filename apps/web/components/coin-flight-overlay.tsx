"use client";

import { moneyAnchorId, type CoinFlightPlan } from "@repo/engine/coin-flights";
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
  // Convert viewport-relative rects into the scrollable content box that
  // `position: absolute` children of `container` are laid out against.
  return {
    x: r.left - c.left + container.scrollLeft + r.width / 2,
    y: r.top - c.top + container.scrollTop + r.height / 2,
  };
}

/**
 * Streams coins one-after-another in a straight line from payer → receiver.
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

    let cancelled = false;

    // Wait a frame so collapsible layout / scroll have settled before measuring.
    const frame = window.requestAnimationFrame(() => {
      if (cancelled) {
        return;
      }

      const next: ResolvedFlight[] = [];
      for (const flight of flights) {
        // Stack → stack so cash leaves and arrives on the amount, not the name.
        const from = readAnchor(moneyAnchorId(flight.from), container);
        const to = readAnchor(moneyAnchorId(flight.to), container);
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
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
    };
  }, [flights, containerRef, onFlightDone]);

  return (
    <div className="pointer-events-none absolute inset-0 z-50 overflow-visible">
      <AnimatePresence>
        {resolved.map((flight) => {
          const half = COIN_SIZE / 2;
          const baseDelay = flight.delayMs / 1000;
          const fromX = flight.fromX - half;
          const fromY = flight.fromY - half;
          const toX = flight.toX - half;
          const toY = flight.toY - half;

          return (
            <div key={flight.id} className="contents">
              {COIN_INDICES.map((coinIndex) => (
                <motion.div
                  key={`${flight.id}-${coinIndex}`}
                  className="absolute will-change-transform"
                  initial={{
                    x: fromX,
                    y: fromY,
                    opacity: 0,
                  }}
                  animate={{
                    x: toX,
                    y: toY,
                    opacity: [0, 1, 1, 0],
                  }}
                  transition={{
                    duration: FLIGHT_DURATION_S,
                    delay: baseDelay + coinIndex * COIN_GAP_S,
                    ease: "easeInOut",
                    opacity: {
                      duration: FLIGHT_DURATION_S,
                      delay: baseDelay + coinIndex * COIN_GAP_S,
                      ease: "linear",
                      times: [0, 0.08, 0.88, 1],
                    },
                  }}
                  onAnimationComplete={() => {
                    if (coinIndex === COIN_INDICES.length - 1) {
                      onFlightDone(flight.id);
                    }
                  }}
                >
                  <CoinGlyph />
                </motion.div>
              ))}
            </div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

const COIN_SIZE = 20;
const COIN_INDICES = [0, 1, 2] as const;
/** How long each coin takes to travel. */
const FLIGHT_DURATION_S = 0.7;
/** Delay between successive coins — keeps visible spacing along the path. */
const COIN_GAP_S = 0.12;

function CoinGlyph({ className = "" }: { className?: string }) {
  return (
    <span
      className={`block h-5 w-5 rounded-full border-2 border-amber-900/60 bg-linear-to-b from-amber-200 via-amber-400 to-amber-600 shadow-[0_2px_6px_rgba(0,0,0,0.45)] ${className}`}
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
        <span className="absolute top-0 right-0 h-3.5 w-3.5 rounded-full border border-amber-800/50 bg-linear-to-b from-amber-200 to-amber-500" />
      </span>
      <span
        className={`font-semibold text-emerald-100/90 tabular-nums ${
          compact ? "text-xs" : "text-sm"
        }`}
      >
        {infinite ? "∞" : `$${amount ?? 0}`}
      </span>
    </div>
  );
}
