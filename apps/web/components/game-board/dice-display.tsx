"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useState, useEffect } from "react";

interface DiceDisplayProps {
  roll: [number, number] | null;
  rolling?: boolean;
}

const DOT_POSITIONS: Record<number, [number, number][]> = {
  1: [[12, 12]],
  2: [[7, 7], [17, 17]],
  3: [[7, 7], [12, 12], [17, 17]],
  4: [[7, 7], [17, 7], [7, 17], [17, 17]],
  5: [[7, 7], [17, 7], [12, 12], [7, 17], [17, 17]],
  6: [[7, 6.5], [17, 6.5], [7, 12], [17, 12], [7, 17.5], [17, 17.5]],
};

function DieFace({ value, size = 48 }: { value: number; size?: number }) {
  const positions = DOT_POSITIONS[value] ?? DOT_POSITIONS[1]!;

  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      style={{ filter: "drop-shadow(0 2px 2px rgba(28,26,36,0.4))" }}
    >
      {/* Die body */}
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
      {/* Dots */}
      {positions.map(([cx, cy]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="2.3" fill="#1c1a24" />
      ))}
    </svg>
  );
}

/** A single die shown while rolling — randomly changes face */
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

export function DiceDisplay({ roll, rolling }: DiceDisplayProps) {
  if (rolling) {
    return (
      <div className="flex items-center gap-2">
        <RollingDie />
        <RollingDie />
      </div>
    );
  }

  if (!roll) {
    return (
      <p className="text-xs italic text-ink-soft/60" style={{ fontSize: "clamp(0.38rem, 0.9vw, 0.6rem)" }}>
        No roll yet
      </p>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <AnimatePresence mode="wait">
        <motion.div
          key={`d1-${roll[0]}`}
          initial={{ scale: 1.5, opacity: 0, y: -8 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          transition={{ type: "spring", stiffness: 400, damping: 20 }}
        >
          <DieFace value={roll[0]} />
        </motion.div>
      </AnimatePresence>

      <AnimatePresence mode="wait">
        <motion.div
          key={`d2-${roll[1]}`}
          initial={{ scale: 1.5, opacity: 0, y: -8 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          transition={{ type: "spring", stiffness: 400, damping: 20, delay: 0.06 }}
        >
          <DieFace value={roll[1]} />
        </motion.div>
      </AnimatePresence>

      <motion.span
        key={roll[0] + roll[1]}
        initial={{ opacity: 0, scale: 0.6 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.15, type: "spring" }}
        className="font-display font-black text-ink"
        style={{ fontSize: "clamp(0.75rem, 2vw, 1.1rem)" }}
      >
        = {roll[0] + roll[1]}
      </motion.span>
    </div>
  );
}
