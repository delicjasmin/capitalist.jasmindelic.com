"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** How long the dice tumble after a roll has landed. */
const DICE_SPIN_MS = 900;
/** Stop the tumble even if the roll action never settles. */
const DICE_SPIN_CAP_MS = 4000;

export function useDiceRolling() {
  const [diceRolling, setDiceRolling] = useState(false);
  const generationRef = useRef(0);
  const timersRef = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  const beginDiceRoll = useCallback(() => {
    const generation = generationRef.current + 1;
    generationRef.current = generation;
    clearTimers();
    setDiceRolling(true);
    timersRef.current.push(
      window.setTimeout(() => {
        if (generationRef.current === generation) {
          setDiceRolling(false);
        }
      }, DICE_SPIN_CAP_MS),
    );
  }, [clearTimers]);

  const finishDiceRoll = useCallback(
    (ok: boolean) => {
      const generation = generationRef.current;
      clearTimers();
      if (!ok) {
        setDiceRolling(false);
        return;
      }
      timersRef.current.push(
        window.setTimeout(() => {
          if (generationRef.current === generation) {
            setDiceRolling(false);
          }
        }, DICE_SPIN_MS),
      );
    },
    [clearTimers],
  );

  return { diceRolling, beginDiceRoll, finishDiceRoll };
}
