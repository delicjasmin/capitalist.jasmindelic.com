"use client";

import { DICE_REVEAL_MS } from "@/hooks/use-animated-player-positions";
import { playDiceRollSound } from "@/lib/game-sounds";
import { motion } from "framer-motion";
import { useEffect, useRef, useState, type ReactNode } from "react";

interface DiceDisplayProps {
  roll: [number, number] | null;
  rolling?: boolean;
  /** When true, dice are the roll control for the local player. */
  canRoll?: boolean;
  onRoll?: () => void;
  disabled?: boolean;
}

const DIE_SIZE = 48;
const SUM_WIDTH = 44;
const DICE_GAP = 10;
/** Extra room so the pulse scale has breathing space inside the box. */
const STAGE_PAD_X = 10;
const STAGE_PAD_Y = 10;
/** Fixed stage: padding + two dice + gaps + sum column. Transform pulse does not change layout. */
const STAGE_WIDTH =
  STAGE_PAD_X * 2 + DIE_SIZE * 2 + DICE_GAP * 2 + SUM_WIDTH;
const STAGE_HEIGHT = STAGE_PAD_Y * 2 + DIE_SIZE;

const DOT_POSITIONS: Record<number, [number, number][]> = {
  1: [[12, 12]],
  2: [
    [7, 7],
    [17, 17],
  ],
  3: [
    [7, 7],
    [12, 12],
    [17, 17],
  ],
  4: [
    [7, 7],
    [17, 7],
    [7, 17],
    [17, 17],
  ],
  5: [
    [7, 7],
    [17, 7],
    [12, 12],
    [7, 17],
    [17, 17],
  ],
  6: [
    [7, 6.5],
    [17, 6.5],
    [7, 12],
    [17, 12],
    [7, 17.5],
    [17, 17.5],
  ],
};

function DieFace({ value, size = DIE_SIZE }: { value: number; size?: number }) {
  const positions = DOT_POSITIONS[value] ?? DOT_POSITIONS[1]!;

  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      style={{ filter: "drop-shadow(0 2px 2px rgba(28,26,36,0.4))" }}
    >
      <rect x="1" y="1" width="22" height="22" rx="5" fill="#FFFCF3" />
      <rect
        x="1"
        y="1"
        width="22"
        height="22"
        rx="5"
        fill="none"
        stroke="#1c1a24"
        strokeWidth="1.6"
      />
      <rect
        x="2.5"
        y="2.5"
        width="9"
        height="9"
        rx="2"
        fill="rgba(255,255,255,0.7)"
        opacity="0.5"
      />
      {positions.map(([cx, cy]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="2.3" fill="#1c1a24" />
      ))}
    </svg>
  );
}

function RollingDie() {
  const [face, setFace] = useState(1);

  useEffect(() => {
    const id = setInterval(() => {
      setFace(Math.floor(Math.random() * 6) + 1);
    }, 80);
    return () => clearInterval(id);
  }, []);

  return (
    <motion.div
      animate={{ rotate: [0, 90, 180, 270, 360] }}
      transition={{ duration: 0.4, repeat: Infinity, ease: "linear" }}
    >
      <DieFace value={face} />
    </motion.div>
  );
}

function DieSlot({ children }: { children: ReactNode }) {
  return (
    <div
      className="flex shrink-0 items-center justify-center"
      style={{ width: DIE_SIZE, height: DIE_SIZE }}
    >
      {children}
    </div>
  );
}

function rollKey(roll: [number, number] | null): string | null {
  return roll ? `${roll[0]}-${roll[1]}` : null;
}

export function DiceDisplay({
  roll,
  rolling = false,
  canRoll = false,
  onRoll,
  disabled = false,
}: DiceDisplayProps) {
  const [displayRoll, setDisplayRoll] = useState<[number, number] | null>(roll);
  const [spinning, setSpinning] = useState(false);

  const spinStartedAtRef = useRef<number | null>(null);
  const revealedKeyRef = useRef<string | null>(rollKey(roll));
  const revealTimerRef = useRef<number | null>(null);
  const pendingRollRef = useRef<[number, number] | null>(null);

  const clearRevealTimer = () => {
    if (revealTimerRef.current !== null) {
      window.clearTimeout(revealTimerRef.current);
      revealTimerRef.current = null;
    }
  };

  const stopSpin = () => {
    clearRevealTimer();
    pendingRollRef.current = null;
    spinStartedAtRef.current = null;
    setSpinning(false);
  };

  useEffect(() => clearRevealTimer, []);

  const startSpin = () => {
    if (spinStartedAtRef.current === null) {
      spinStartedAtRef.current = Date.now();
      playDiceRollSound();
    }
    setSpinning(true);
  };

  const revealWhenReady = (next: [number, number]) => {
    pendingRollRef.current = next;
    clearRevealTimer();

    const started = spinStartedAtRef.current ?? Date.now();
    if (spinStartedAtRef.current === null) {
      spinStartedAtRef.current = started;
    }

    const remaining = Math.max(0, DICE_REVEAL_MS - (Date.now() - started));
    revealTimerRef.current = window.setTimeout(() => {
      const finalRoll = pendingRollRef.current;
      if (!finalRoll) {
        return;
      }
      setDisplayRoll(finalRoll);
      setSpinning(false);
      spinStartedAtRef.current = null;
      revealedKeyRef.current = rollKey(finalRoll);
      pendingRollRef.current = null;
      revealTimerRef.current = null;
    }, remaining);
  };

  // Local player clicked roll.
  useEffect(() => {
    if (rolling) {
      startSpin();
      return;
    }

    // Orphaned spin (e.g. end-turn briefly looked like a roll) — cancel unless
    // a real result is already queued for reveal.
    if (pendingRollRef.current === null && spinStartedAtRef.current !== null) {
      stopSpin();
    }
  }, [rolling]);

  // New result from server (local or remote).
  useEffect(() => {
    if (!roll) {
      // End turn clears lastDiceRoll — keep the last faces on screen, but allow
      // the same numbers to animate again on a later roll.
      revealedKeyRef.current = null;
      if (pendingRollRef.current === null) {
        stopSpin();
      }
      return;
    }

    const key = rollKey(roll);
    if (!key || key === revealedKeyRef.current) {
      return;
    }

    startSpin();
    revealWhenReady(roll);
  }, [roll?.[0], roll?.[1], roll]);

  const isSpinning = spinning || rolling;
  const interactive = canRoll && !isSpinning && !disabled;
  const idleFaces: [number, number] = displayRoll ?? [1, 1];

  const stage = (
    <motion.div
      className="flex items-center justify-center"
      style={{ width: STAGE_WIDTH, height: STAGE_HEIGHT, gap: DICE_GAP }}
      animate={interactive ? { scale: [1, 1.08, 1] } : { scale: 1 }}
      transition={
        interactive
          ? { duration: 1.1, repeat: Infinity, ease: "easeInOut" }
          : { duration: 0.15 }
      }
    >
      <DieSlot>
        {isSpinning ? <RollingDie /> : <DieFace value={idleFaces[0]} />}
      </DieSlot>
      <DieSlot>
        {isSpinning ? <RollingDie /> : <DieFace value={idleFaces[1]} />}
      </DieSlot>
      <div
        className="font-display text-ink flex shrink-0 items-center justify-center font-black tabular-nums"
        style={{
          width: SUM_WIDTH,
          height: STAGE_HEIGHT,
          fontSize: "clamp(0.75rem, 2vw, 1.1rem)",
        }}
        aria-hidden={isSpinning || !displayRoll}
      >
        {!isSpinning && displayRoll
          ? `=${displayRoll[0] + displayRoll[1]}`
          : null}
      </div>
    </motion.div>
  );

  if (interactive || canRoll) {
    return (
      <button
        type="button"
        onClick={interactive ? onRoll : undefined}
        disabled={!interactive}
        className="flex w-full items-center justify-center overflow-visible rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-gold disabled:cursor-default"
        style={{ minHeight: STAGE_HEIGHT }}
        aria-label="Roll dice"
      >
        {stage}
      </button>
    );
  }

  return (
    <div
      className="flex w-full items-center justify-center overflow-visible"
      style={{ minHeight: STAGE_HEIGHT }}
    >
      {stage}
    </div>
  );
}
