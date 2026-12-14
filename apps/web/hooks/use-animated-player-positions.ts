"use client";

import {
  playCardDrawSound,
  playMoveEndSound,
  playMoveSound,
} from "@/lib/game-sounds";
import {
  AUDIT_OFFICE_INDEX,
  BOARD_SIZE,
  GO_TO_AUDIT_INDEX,
  getSpace,
} from "@repo/shared";
import type { GameState } from "@repo/types";
import { useEffect, useRef, useState } from "react";

/** Minimum time the dice stay spinning so SFX and animation finish before the pawn moves. */
export const DICE_REVEAL_MS = 700;

/** Time between board steps — tuned to match the pawn layout tween. */
export const PAWN_STEP_MS = 280;

/** Pause on a card space before jumping / stepping away. */
export const CARD_HOLD_MS = 900;

function forwardDistance(from: number, to: number): number {
  return (to - from + BOARD_SIZE) % BOARD_SIZE;
}

function backwardDistance(from: number, to: number): number {
  return (from - to + BOARD_SIZE) % BOARD_SIZE;
}

function buildForwardPath(from: number, steps: number): number[] {
  const path: number[] = [];
  for (let i = 1; i <= steps; i += 1) {
    path.push((from + i) % BOARD_SIZE);
  }
  return path;
}

function buildBackwardPath(from: number, steps: number): number[] {
  const path: number[] = [];
  for (let i = 1; i <= steps; i += 1) {
    path.push((from - i + BOARD_SIZE) % BOARD_SIZE);
  }
  return path;
}

function isCardSpace(index: number): boolean {
  const kind = getSpace(index).kind;
  return kind === "wildcard" || kind === "bailout_fund";
}

type AfterHold =
  { type: "snap"; to: number } | { type: "walk"; path: number[] };

export interface MovePlan {
  walkPath: number[];
  startDelay: number;
  stepMs: number;
  cardHoldMs: number;
  playCardDraw: boolean;
  afterHold: AfterHold | null;
}

export function planPlayerMove(
  from: number,
  to: number,
  newlyJailed: boolean,
  diceSum: number | null,
  /** True when this jail happened on the dice roll itself (third doubles). */
  rolledIntoJail = false,
): MovePlan {
  if (from === to) {
    return {
      walkPath: [],
      startDelay: 0,
      stepMs: PAWN_STEP_MS,
      cardHoldMs: 0,
      playCardDraw: false,
      afterHold: newlyJailed ? { type: "snap", to } : null,
    };
  }

  // Leaving a card space
  const rollSum =
    isCardSpace(from) &&
    diceSum !== null &&
    forwardDistance(from, to) !== diceSum
      ? null
      : diceSum;
  const diceLanding = rollSum !== null ? (from + rollSum) % BOARD_SIZE : null;

  // Dice → card space → card moves you elsewhere.
  if (
    diceLanding !== null &&
    rollSum !== null &&
    isCardSpace(diceLanding) &&
    to !== diceLanding
  ) {
    const walkPath = buildForwardPath(from, rollSum);
    const bwd = backwardDistance(diceLanding, to);

    const afterHold: AfterHold =
      bwd > 0 && bwd <= 3
        ? { type: "walk", path: buildBackwardPath(diceLanding, bwd) }
        : { type: "snap", to };

    return {
      walkPath,
      startDelay: DICE_REVEAL_MS,
      stepMs: PAWN_STEP_MS,
      cardHoldMs: CARD_HOLD_MS,
      playCardDraw: true,
      afterHold,
    };
  }

  // Dice landed on go-to-audit → walk there, then snap to jail.
  if (
    newlyJailed &&
    to === AUDIT_OFFICE_INDEX &&
    rollSum !== null &&
    (from + rollSum) % BOARD_SIZE === GO_TO_AUDIT_INDEX
  ) {
    const walkPath = buildForwardPath(from, rollSum);
    return {
      walkPath,
      startDelay: DICE_REVEAL_MS,
      stepMs: PAWN_STEP_MS,
      cardHoldMs: 0,
      playCardDraw: false,
      afterHold: { type: "snap", to: AUDIT_OFFICE_INDEX },
    };
  }

  // Third consecutive doubles: the token never leaves its square. Show the
  // dice, pause, then snap to jail. Card and tax jail keep the hold below.
  if (
    rolledIntoJail &&
    newlyJailed &&
    to === AUDIT_OFFICE_INDEX &&
    rollSum !== null &&
    (from + rollSum) % BOARD_SIZE !== GO_TO_AUDIT_INDEX
  ) {
    return {
      walkPath: [from],
      startDelay: DICE_REVEAL_MS,
      stepMs: PAWN_STEP_MS,
      cardHoldMs: CARD_HOLD_MS,
      playCardDraw: false,
      afterHold: { type: "snap", to: AUDIT_OFFICE_INDEX },
    };
  }

  // Card / tax send to jail — hold on the current tile, then snap.
  if (newlyJailed && to === AUDIT_OFFICE_INDEX) {
    return {
      walkPath: [from],
      startDelay: 0,
      stepMs: PAWN_STEP_MS,
      cardHoldMs: CARD_HOLD_MS,
      playCardDraw: false,
      afterHold: { type: "snap", to },
    };
  }

  const fwd = forwardDistance(from, to);
  const bwd = backwardDistance(from, to);

  // Normal dice roll (including landing on a card that does not move you).
  if (rollSum !== null && fwd === rollSum) {
    const walkPath = buildForwardPath(from, rollSum);
    return {
      walkPath,
      startDelay: DICE_REVEAL_MS,
      stepMs: PAWN_STEP_MS,
      cardHoldMs: 0,
      playCardDraw: isCardSpace(to),
      afterHold: null,
    };
  }

  // Standalone go-back (should be rare without the card-space leg).
  if (bwd > 0 && bwd <= 3 && bwd < fwd) {
    const walkPath = buildBackwardPath(from, bwd);
    return {
      walkPath,
      startDelay: 0,
      stepMs: PAWN_STEP_MS,
      cardHoldMs: 0,
      playCardDraw: false,
      afterHold: null,
    };
  }

  // Card advance / teleport without a dice-to-card leg — jump, don't rush-walk.
  return {
    walkPath: [],
    startDelay: 0,
    stepMs: PAWN_STEP_MS,
    cardHoldMs: 0,
    playCardDraw: false,
    afterHold: { type: "snap", to },
  };
}

export function movePlanDurationMs(plan: MovePlan): number {
  const walkMs = plan.walkPath.length * plan.stepMs;
  const afterMs =
    plan.afterHold?.type === "walk"
      ? plan.afterHold.path.length * plan.stepMs
      : 0;
  return plan.startDelay + walkMs + plan.cardHoldMs + afterMs;
}

export function estimateMoveAnimationMs(
  from: number | undefined,
  to: number,
  diceSum: number | null,
  newlyJailed: boolean,
  rolledIntoJail = false,
): number {
  if (from === undefined) {
    return newlyJailed ? PAWN_STEP_MS : 0;
  }
  return movePlanDurationMs(
    planPlayerMove(from, to, newlyJailed, diceSum, rolledIntoJail),
  );
}

export interface AnimatedPlayerPositionsResult {
  positions: Map<string, number>;
  /** True while any pawn is mid-walk / card-hold. */
  isAnimating: boolean;
}

interface ActiveWalk {
  plan: MovePlan;
  generation: number;
}

/**
 * Pawn display model:
 * - Snaps/teleports derive directly from server position (no mirrored visual state).
 * - Walks overlay a temporary step position until the timed path finishes.
 *
 * Position changes are reconciled during render (React's "adjust state when props
 * change" pattern). The effect only runs timer-driven walk steps — never owns
 * snap/teleport display state — so rapid teleports cannot wedge `isAnimating`.
 */
export function useAnimatedPlayerPositions(
  state: GameState | null | undefined,
): AnimatedPlayerPositionsResult {
  const [anchorPosById, setAnchorPosById] = useState<Record<string, number>>(
    {},
  );
  const [anchorJailById, setAnchorJailById] = useState<Record<string, boolean>>(
    {},
  );
  const [activeWalks, setActiveWalks] = useState<Record<string, ActiveWalk>>(
    {},
  );
  const [walkPosById, setWalkPosById] = useState<Record<string, number>>({});

  // Reconcile server positions → snap (derived) or start/cancel walks.
  if (state) {
    const dice = state.lastDiceRoll;
    const diceSum = dice ? dice[0] + dice[1] : null;

    let nextAnchor: Record<string, number> | null = null;
    let nextJail: Record<string, boolean> | null = null;
    let nextWalks: Record<string, ActiveWalk> | null = null;
    let nextWalkPos: Record<string, number> | null = null;
    let walksDirty = false;

    for (const player of state.players) {
      const playerId = player.playerId;
      const to = player.position;
      const from: number | undefined = (nextAnchor ?? anchorPosById)[playerId];
      const isJailed = playerId in state.jail;
      const wasJailed: boolean =
        (nextJail !== null ? nextJail : anchorJailById)[playerId] ?? false;
      const newlyJailed = isJailed && !wasJailed;

      if (from === undefined) {
        nextAnchor = { ...(nextAnchor ?? anchorPosById), [playerId]: to };
        nextJail = {
          ...(nextJail ?? anchorJailById),
          [playerId]: isJailed,
        };
        continue;
      }

      if (wasJailed !== isJailed) {
        nextJail = {
          ...(nextJail ?? anchorJailById),
          [playerId]: isJailed,
        };
      }

      if (from === to) {
        continue;
      }

      nextAnchor = { ...(nextAnchor ?? anchorPosById), [playerId]: to };
      nextJail = {
        ...(nextJail ?? anchorJailById),
        [playerId]: isJailed,
      };

      const rolledIntoJail =
        newlyJailed &&
        (state.lastActionType === "roll_dice" ||
          state.lastActionType === "debug_roll_dice");
      const plan = planPlayerMove(
        from,
        to,
        newlyJailed,
        diceSum,
        rolledIntoJail,
      );
      const currentWalk = (nextWalks ?? activeWalks)[playerId];
      const generation = (currentWalk?.generation ?? 0) + 1;

      if (plan.walkPath.length === 0) {
        // Snap/teleport: drop any in-flight walk. Display derives from `to`.
        if (
          currentWalk ||
          (nextWalkPos ?? walkPosById)[playerId] !== undefined
        ) {
          walksDirty = true;
          nextWalks = { ...(nextWalks ?? activeWalks) };
          delete nextWalks[playerId];
          nextWalkPos = { ...(nextWalkPos ?? walkPosById) };
          delete nextWalkPos[playerId];
        }
        continue;
      }

      walksDirty = true;
      nextWalks = {
        ...(nextWalks ?? activeWalks),
        [playerId]: { plan, generation },
      };
      nextWalkPos = {
        ...(nextWalkPos ?? walkPosById),
        [playerId]: from,
      };
    }

    if (nextAnchor) {
      setAnchorPosById(nextAnchor);
    }
    if (nextJail) {
      setAnchorJailById(nextJail);
    }
    if (walksDirty) {
      setActiveWalks(nextWalks ?? {});
      setWalkPosById(nextWalkPos ?? {});
    }
  }

  const positions = new Map<string, number>();
  if (state) {
    for (const player of state.players) {
      const walkPos = walkPosById[player.playerId];
      positions.set(
        player.playerId,
        walkPos !== undefined ? walkPos : player.position,
      );
    }
  }

  const isAnimating = Object.keys(walkPosById).length > 0;

  // Per-player timer driver. Only (re)starts a walk when its generation changes,
  // so one pawn starting/finishing does not reset another mid-path.
  const runningGenerationsRef = useRef<Map<string, number>>(new Map());
  const timersByPlayerRef = useRef<Map<string, number[]>>(new Map());

  useEffect(() => {
    const runningGenerations = runningGenerationsRef.current;
    const timersByPlayer = timersByPlayerRef.current;
    const activeIds = new Set(Object.keys(activeWalks));

    const stopPlayer = (playerId: string) => {
      const timers = timersByPlayer.get(playerId);
      if (timers) {
        for (const id of timers) {
          window.clearTimeout(id);
        }
        timersByPlayer.delete(playerId);
      }
      runningGenerations.delete(playerId);
    };

    for (const playerId of [...runningGenerations.keys()]) {
      if (!activeIds.has(playerId)) {
        stopPlayer(playerId);
      }
    }

    for (const [playerId, walk] of Object.entries(activeWalks)) {
      if (runningGenerations.get(playerId) === walk.generation) {
        continue;
      }

      stopPlayer(playerId);
      runningGenerations.set(playerId, walk.generation);

      const { plan, generation } = walk;
      const timers: number[] = [];
      timersByPlayer.set(playerId, timers);

      const isAlive = () => runningGenerations.get(playerId) === generation;

      const clearWalk = () => {
        if (!isAlive()) {
          return;
        }
        stopPlayer(playerId);
        setActiveWalks((current) => {
          const currentWalk = current[playerId];
          if (!currentWalk || currentWalk.generation !== generation) {
            return current;
          }
          const next = { ...current };
          delete next[playerId];
          return next;
        });
        setWalkPosById((current) => {
          if (current[playerId] === undefined) {
            return current;
          }
          const next = { ...current };
          delete next[playerId];
          return next;
        });
      };

      const setStep = (stepPos: number) => {
        if (!isAlive()) {
          return;
        }
        setWalkPosById((current) =>
          current[playerId] === stepPos
            ? current
            : { ...current, [playerId]: stepPos },
        );
      };

      const runWalk = (
        path: number[],
        baseDelay: number,
        onComplete: () => void,
      ) => {
        if (path.length === 0) {
          onComplete();
          return;
        }

        path.forEach((stepPos, index) => {
          const isLast = index === path.length - 1;
          const delay = baseDelay + index * plan.stepMs;
          timers.push(
            window.setTimeout(() => {
              if (!isAlive()) {
                return;
              }

              setStep(stepPos);

              if (isLast) {
                playMoveEndSound();
                if (
                  plan.playCardDraw &&
                  path === plan.walkPath &&
                  isCardSpace(stepPos)
                ) {
                  playCardDrawSound();
                }
                onComplete();
              } else {
                playMoveSound();
              }
            }, delay),
          );
        });
      };

      const afterFirstLeg = () => {
        if (!isAlive()) {
          return;
        }

        const afterHold = plan.afterHold;

        if (plan.cardHoldMs > 0) {
          timers.push(
            window.setTimeout(() => {
              if (!isAlive()) {
                return;
              }

              if (!afterHold) {
                clearWalk();
                return;
              }

              if (afterHold.type === "snap") {
                setStep(afterHold.to);
                clearWalk();
                return;
              }

              runWalk(afterHold.path, 0, clearWalk);
            }, plan.cardHoldMs),
          );
          return;
        }

        if (afterHold?.type === "snap") {
          timers.push(
            window.setTimeout(() => {
              if (!isAlive()) {
                return;
              }
              setStep(afterHold.to);
              clearWalk();
            }, plan.stepMs),
          );
          return;
        }

        if (afterHold?.type === "walk") {
          runWalk(afterHold.path, 0, clearWalk);
          return;
        }

        clearWalk();
      };

      runWalk(plan.walkPath, plan.startDelay, afterFirstLeg);
    }
  }, [activeWalks]);

  useEffect(() => {
    const timersByPlayer = timersByPlayerRef.current;
    const runningGenerations = runningGenerationsRef.current;
    return () => {
      for (const timers of timersByPlayer.values()) {
        for (const id of timers) {
          window.clearTimeout(id);
        }
      }
      timersByPlayer.clear();
      runningGenerations.clear();
    };
  }, []);

  return {
    positions,
    isAnimating,
  };
}
