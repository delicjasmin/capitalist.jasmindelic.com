"use client";

import { motion } from "framer-motion";
import type { GameEvent } from "@repo/types";

interface FreeParkingRobberyToastProps {
  event: GameEvent;
  playerName: string;
}

export function FreeParkingRobberyToast({
  event,
  playerName,
}: FreeParkingRobberyToastProps) {
  const amount = event.amount ?? 0;

  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 top-6 z-50 flex justify-center px-4"
    >
      <motion.div
        initial={{ opacity: 0, y: -24, scale: 0.92 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -16, scale: 0.95 }}
        transition={{ type: "spring", stiffness: 380, damping: 28 }}
        className="max-w-md rounded-2xl border border-red-400/40 bg-red-950/90 px-6 py-4 text-center shadow-2xl shadow-red-950/50 backdrop-blur-sm"
        style={{ boxShadow: "0 4px 32px rgba(153,27,27,0.5)" }}
      >
        <p className="text-xs font-semibold tracking-[0.2em] text-red-200/80 uppercase">
          Free Parking
        </p>
        <p className="mt-2 text-lg font-bold text-white">
          💀 A thief stole{" "}
          <span className="text-red-200">${amount.toLocaleString()}</span> from{" "}
          <span className="text-red-100">{playerName}</span>!
        </p>
        <p className="mt-1 text-sm text-red-200/70">
          The stolen cash is gone for good.
        </p>
      </motion.div>
    </div>
  );
}
