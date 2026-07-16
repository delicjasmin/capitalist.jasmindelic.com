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

  const diceLanding = diceSum !== null ? (from + diceSum) % BOARD_SIZE : null;

  // Dice → card space → card moves you elsewhere.
  if (
    diceLanding !== null &&
    diceSum !== null &&
    isCardSpace(diceLanding) &&
    to !== diceLanding
  ) {
    const walkPath = buildForwardPath(from, diceSum);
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
    diceSum !== null &&
    (from + diceSum) % BOARD_SIZE === GO_TO_AUDIT_INDEX
  ) {
    const walkPath = buildForwardPath(from, diceSum);
    return {
      walkPath,
      startDelay: DICE_REVEAL_MS,
      stepMs: PAWN_STEP_MS,
      cardHoldMs: 0,
      playCardDraw: false,
      afterHold: { type: "snap", to: AUDIT_OFFICE_INDEX },
    };
  }

  // Direct send to jail (card / triples) — teleport.
  if (newlyJailed && to === AUDIT_OFFICE_INDEX) {
    return {
      walkPath: [],
      startDelay: 0,
      stepMs: PAWN_STEP_MS,
      cardHoldMs: 0,
      playCardDraw: false,
      afterHold: { type: "snap", to },
    };
  }

  const fwd = forwardDistance(from, to);
  const bwd = backwardDistance(from, to);

  // Normal dice roll (including landing on a card that does not move you).
  if (diceSum !== null && fwd === diceSum) {
    const walkPath = buildForwardPath(from, diceSum);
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

  // Card advance / debug without a dice-to-card leg — jump, don't rush-walk.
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
): number {
  if (from === undefined) {
    return newlyJailed ? PAWN_STEP_MS : 0;
  }
  return movePlanDurationMs(planPlayerMove(from, to, newlyJailed, diceSum));
}

export interface AnimatedPlayerPositionsResult {
  positions: Map<string, number>;
  /** True while any pawn is mid-walk / card-hold (including the render before timers start). */
  isAnimating: boolean;
}

export function useAnimatedPlayerPositions(
  state: GameState | null | undefined,
): AnimatedPlayerPositionsResult {
  const [visualById, setVisualById] = useState<Record<string, number>>({});
  const [animatingCount, setAnimatingCount] = useState(0);
  const syncedRef = useRef(false);
  const serverPosRef = useRef<Record<string, number>>({});
  const wasJailedRef = useRef<Record<string, boolean>>({});
  const timersByPlayerRef = useRef<Map<string, number[]>>(new Map());
  const generationByPlayerRef = useRef<Map<string, number>>(new Map());
  /** Players currently counted in `animatingCount` (walk in progress). */
  const animatingPlayersRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    return () => {
      for (const timers of timersByPlayerRef.current.values()) {
        for (const id of timers) {
          window.clearTimeout(id);
        }
      }
      timersByPlayerRef.current.clear();
      animatingPlayersRef.current.clear();
    };
  }, []);

  // Read refs each render (do not memoize): the move effect updates
  // serverPosRef before animatingCount changes, and a memo on `state`
  // would stick at `true` forever after the walk finishes.
  const hasPendingDelta =
    !!state &&
    syncedRef.current &&
    state.players.some((player) => {
      const tracked = serverPosRef.current[player.playerId];
      return tracked !== undefined && tracked !== player.position;
    });

  useEffect(() => {
    if (!state) {
      return;
    }

    if (!syncedRef.current) {
      const initial: Record<string, number> = {};
      const jailed: Record<string, boolean> = {};
      for (const player of state.players) {
        initial[player.playerId] = player.position;
        jailed[player.playerId] = player.playerId in state.jail;
      }
      serverPosRef.current = { ...initial };
      wasJailedRef.current = jailed;
      setVisualById(initial);
      syncedRef.current = true;
      return;
    }

    const dice = state.lastDiceRoll;
    const diceSum = dice ? dice[0] + dice[1] : null;
    const nextVisualPatches: Record<string, number> = {};

    for (const player of state.players) {
      const playerId = player.playerId;
      const to = player.position;
      const from = serverPosRef.current[playerId];
      const wasJailed = wasJailedRef.current[playerId] ?? false;
      const isJailed = playerId in state.jail;
      const newlyJailed = isJailed && !wasJailed;

      wasJailedRef.current[playerId] = isJailed;

      if (from === undefined) {
        serverPosRef.current[playerId] = to;
        nextVisualPatches[playerId] = to;
        continue;
      }

      if (from === to) {
        continue;
      }

      serverPosRef.current[playerId] = to;

      const plan = planPlayerMove(from, to, newlyJailed, diceSum);

      // Cancel any in-flight walk for this player. Clearing timers alone used to
      // leak animatingCount (finish never ran), which blocked end-turn / debt UI.
      const existing = timersByPlayerRef.current.get(playerId) ?? [];
      for (const id of existing) {
        window.clearTimeout(id);
      }
      timersByPlayerRef.current.set(playerId, []);

      const generation = (generationByPlayerRef.current.get(playerId) ?? 0) + 1;
      generationByPlayerRef.current.set(playerId, generation);

      const isAlive = () =>
        generationByPlayerRef.current.get(playerId) === generation;

      const releaseAnimating = () => {
        if (!animatingPlayersRef.current.has(playerId)) {
          return;
        }
        animatingPlayersRef.current.delete(playerId);
        setAnimatingCount((count) => Math.max(0, count - 1));
      };

      if (plan.walkPath.length === 0) {
        releaseAnimating();
        nextVisualPatches[playerId] =
          plan.afterHold?.type === "snap" ? plan.afterHold.to : to;
        continue;
      }

      nextVisualPatches[playerId] = from;
      if (!animatingPlayersRef.current.has(playerId)) {
        animatingPlayersRef.current.add(playerId);
        setAnimatingCount((count) => count + 1);
      }

      const timers: number[] = [];
      let finished = false;
      const finish = () => {
        if (finished || !isAlive()) {
          return;
        }
        finished = true;
        releaseAnimating();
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
          const timerId = window.setTimeout(() => {
            if (!isAlive()) {
              return;
            }

            setVisualById((current) => ({
              ...current,
              [playerId]: stepPos,
            }));

            if (isLast) {
              playMoveEndSound();
              // Card draw on arriving at the card space (first leg complete).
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
          }, delay);
          timers.push(timerId);
        });
      };

      const afterFirstLeg = () => {
        if (!isAlive()) {
          return;
        }

        const afterHold = plan.afterHold;

        if (plan.cardHoldMs > 0) {
          const holdTimer = window.setTimeout(() => {
            if (!isAlive()) {
              return;
            }

            if (!afterHold) {
              finish();
              return;
            }

            if (afterHold.type === "snap") {
              const snapTo = afterHold.to;
              setVisualById((current) => ({
                ...current,
                [playerId]: snapTo,
              }));
              finish();
              return;
            }

            runWalk(afterHold.path, 0, finish);
            timersByPlayerRef.current.set(playerId, timers);
          }, plan.cardHoldMs);
          timers.push(holdTimer);
          timersByPlayerRef.current.set(playerId, timers);
          return;
        }

        if (afterHold?.type === "snap") {
          const snapTo = afterHold.to;
          const snapTimer = window.setTimeout(() => {
            if (!isAlive()) {
              return;
            }
            setVisualById((current) => ({
              ...current,
              [playerId]: snapTo,
            }));
            finish();
          }, plan.stepMs);
          timers.push(snapTimer);
          timersByPlayerRef.current.set(playerId, timers);
          return;
        }

        if (afterHold?.type === "walk") {
          runWalk(afterHold.path, 0, finish);
          timersByPlayerRef.current.set(playerId, timers);
          return;
        }

        finish();
      };

      runWalk(plan.walkPath, plan.startDelay, afterFirstLeg);
      timersByPlayerRef.current.set(playerId, timers);
    }

    if (Object.keys(nextVisualPatches).length > 0) {
      setVisualById((current) => ({ ...current, ...nextVisualPatches }));
    }
  }, [state]);

  return {
    positions: new Map(Object.entries(visualById)),
    isAnimating: animatingCount > 0 || hasPendingDelta,
  };
}
