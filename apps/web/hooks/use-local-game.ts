"use client";

import { getControlUserId } from "@/lib/local-game/actors";
import {
  abandonLocalMatch,
  addLocalSeat,
  applyLocalAction,
  botActionDelayMs,
  canStartLocalMatch,
  createDraftSnapshot,
  finalizeSeatName,
  hydrateLocalMatch,
  persistSnapshot,
  pickBotAction,
  removeLocalSeat,
  renameLocalSeat,
  setLocalSeatKind,
  shouldRunBotTurn,
  startLocalMatch,
} from "@/lib/local-game/session";
import type {
  LocalMatchSnapshot,
  LocalSeatKind,
} from "@/lib/local-game/types";
import {
  isGameFinished,
  resolveUnpayableDebtState,
} from "@repo/engine";
import { resolveStaleGoRace } from "@repo/engine/go-race";
import type { GameAction } from "@repo/types";
import type { MutableRefObject } from "react";
import { useCallback, useEffect, useRef, useState } from "react";

const HOST_FALLBACK = "local:host";

function reconcile(state: NonNullable<LocalMatchSnapshot["state"]>) {
  return resolveUnpayableDebtState(resolveStaleGoRace(state));
}

export interface LocalGameGateRefs {
  isLeaderRef: MutableRefObject<boolean>;
  isAnimatingRef: MutableRefObject<boolean>;
}

export function useLocalGame(hostName = "Player 1", gates?: LocalGameGateRefs) {
  const [snapshot, setSnapshot] = useState<LocalMatchSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const snapshotRef = useRef<LocalMatchSnapshot | null>(null);
  const botTimerRef = useRef<number | null>(null);
  const botGenerationRef = useRef(0);
  const matchGenerationRef = useRef(0);
  const reconcileDirtyRef = useRef(false);
  const isLeaderRef = gates?.isLeaderRef;
  const isAnimatingRef = gates?.isAnimatingRef;

  useEffect(() => {
    snapshotRef.current = snapshot;
  }, [snapshot]);

  const commit = useCallback(async (next: LocalMatchSnapshot, generation?: number) => {
    const gen = generation ?? matchGenerationRef.current;
    if (gen !== matchGenerationRef.current) {
      return;
    }
    snapshotRef.current = next;
    setSnapshot(next);
    await persistSnapshot(next);
    if (gen !== matchGenerationRef.current) {
      const latest = snapshotRef.current;
      if (latest) {
        await persistSnapshot(latest);
      }
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const hydrated = await hydrateLocalMatch(hostName);
        if (!cancelled) {
          reconcileDirtyRef.current = hydrated.reconcileChanged;
          snapshotRef.current = hydrated.snapshot;
          setSnapshot(hydrated.snapshot);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load match");
          const draft = createDraftSnapshot(hostName);
          snapshotRef.current = draft;
          setSnapshot(draft);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hostName]);

  useEffect(() => {
    if (!snapshot || !reconcileDirtyRef.current) {
      return;
    }
    if (isLeaderRef && !isLeaderRef.current) {
      return;
    }
    reconcileDirtyRef.current = false;
    void persistSnapshot(snapshot);
  }, [snapshot, isLeaderRef]);

  const clearBotTimer = useCallback(() => {
    if (botTimerRef.current != null) {
      window.clearTimeout(botTimerRef.current);
      botTimerRef.current = null;
    }
  }, []);

  const dispatchAction = useCallback(
    async (action: GameAction, actorId: string) => {
      const generation = matchGenerationRef.current;
      const current = snapshotRef.current;
      if (!current) {
        return { ok: false as const, reason: "No match" };
      }
      if (isLeaderRef && !isLeaderRef.current) {
        return { ok: false as const, reason: "This tab is not in control" };
      }

      const result = applyLocalAction(current, action, actorId);
      if (!result.ok) {
        setError(result.reason);
        return result;
      }

      if (generation !== matchGenerationRef.current) {
        return { ok: false as const, reason: "Match was reset" };
      }

      setError(null);
      await commit(result.snapshot, generation);
      return result;
    },
    [commit, isLeaderRef],
  );

  useEffect(() => {
    clearBotTimer();
    if (!snapshot) {
      return;
    }

    let cancelled = false;
    const generation = ++botGenerationRef.current;

    const runWhenReady = () => {
      if (cancelled || generation !== botGenerationRef.current) {
        return;
      }
      if (isLeaderRef && !isLeaderRef.current) {
        return;
      }
      if (isAnimatingRef?.current) {
        botTimerRef.current = window.setTimeout(runWhenReady, 120);
        return;
      }

      const current = snapshotRef.current;
      if (!current) {
        return;
      }
      const botId = shouldRunBotTurn(
        current,
        !isLeaderRef || isLeaderRef.current,
      );
      if (!botId || !current.state) {
        return;
      }

      const delay = botActionDelayMs(
        current.state.phase,
        current.state,
        botId,
      );
      botTimerRef.current = window.setTimeout(() => {
        void (async () => {
          if (cancelled || generation !== botGenerationRef.current) {
            return;
          }
          if (isAnimatingRef?.current) {
            runWhenReady();
            return;
          }
          const latest = snapshotRef.current;
          if (!latest?.state) {
            return;
          }
          const action = pickBotAction(latest.state, botId);
          if (!action) {
            return;
          }
          await dispatchAction(action, botId);
        })();
      }, delay);
    };

    runWhenReady();

    return () => {
      cancelled = true;
      clearBotTimer();
    };
  }, [snapshot, dispatchAction, clearBotTimer, isLeaderRef, isAnimatingRef]);

  useEffect(() => {
    if (!snapshot?.state || snapshot.status !== "IN_PROGRESS") {
      return;
    }

    const phase = snapshot.state.phase;
    if (phase !== "go_race_betting" && phase !== "go_race") {
      return;
    }

    const generation = matchGenerationRef.current;
    const id = window.setInterval(() => {
      if (generation !== matchGenerationRef.current) {
        return;
      }
      if (isLeaderRef && !isLeaderRef.current) {
        return;
      }
      const current = snapshotRef.current;
      if (!current?.state || current.status !== "IN_PROGRESS") {
        return;
      }

      const before = current.state;
      const reconciled = reconcile(before);
      if (
        reconciled.phase !== before.phase ||
        reconciled.goRace?.stage !== before.goRace?.stage ||
        reconciled.eventSeq !== before.eventSeq ||
        reconciled.goRace?.raceStartedAtMs !== before.goRace?.raceStartedAtMs
      ) {
        void commit(
          {
            ...current,
            state: reconciled,
            status: isGameFinished(reconciled) ? "FINISHED" : current.status,
            updatedAt: Date.now(),
          },
          generation,
        );
        return;
      }
    }, 500);

    return () => window.clearInterval(id);
  }, [snapshot, commit, isLeaderRef]);

  const reloadFromDisk = useCallback(async () => {
    const generation = matchGenerationRef.current;
    const hydrated = await hydrateLocalMatch(hostName);
    if (generation !== matchGenerationRef.current) {
      return;
    }
    reconcileDirtyRef.current = hydrated.reconcileChanged;
    snapshotRef.current = hydrated.snapshot;
    setSnapshot(hydrated.snapshot);
  }, [hostName]);

  const updateSeats = useCallback(
    async (updater: (current: LocalMatchSnapshot) => LocalMatchSnapshot) => {
      const current = snapshotRef.current;
      if (!current || current.status !== "WAITING") {
        return;
      }
      await commit(updater(current));
    },
    [commit],
  );

  return {
    snapshot,
    loading,
    error,
    setError,
    controlUserId: snapshot
      ? getControlUserId(snapshot.state, snapshot.seats, snapshot.hostPlayerId)
      : HOST_FALLBACK,
    canStart: snapshot ? canStartLocalMatch(snapshot) : false,
    dispatchAction,
    addSeat: (kind: LocalSeatKind = "bot") =>
      updateSeats((current) => addLocalSeat(current, kind)),
    removeSeat: (playerId: string) =>
      updateSeats((current) => removeLocalSeat(current, playerId)),
    renameSeat: (playerId: string, name: string) =>
      updateSeats((current) => renameLocalSeat(current, playerId, name)),
    finalizeRename: (playerId: string) =>
      updateSeats((current) => {
        const seat = current.seats.find((entry) => entry.playerId === playerId);
        if (!seat) {
          return current;
        }
        return renameLocalSeat(
          current,
          playerId,
          finalizeSeatName(
            seat.name,
            seat.kind,
            seat.seat,
            current.seats,
            seat.playerId,
          ),
        );
      }),
    setSeatKind: (playerId: string, kind: LocalSeatKind) =>
      updateSeats((current) => setLocalSeatKind(current, playerId, kind)),
    start: async () => {
      const current = snapshotRef.current;
      if (!current) {
        return;
      }
      try {
        await commit(startLocalMatch(current));
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not start");
      }
    },
    newMatch: async () => {
      clearBotTimer();
      botGenerationRef.current += 1;
      matchGenerationRef.current += 1;
      const generation = matchGenerationRef.current;
      await abandonLocalMatch();
      await commit(createDraftSnapshot(hostName), generation);
    },
    reloadFromDisk,
    abandon: async () => {
      clearBotTimer();
      botGenerationRef.current += 1;
      matchGenerationRef.current += 1;
      const generation = matchGenerationRef.current;
      const draft = createDraftSnapshot(hostName);
      snapshotRef.current = draft;
      setSnapshot(draft);
      await abandonLocalMatch();
      await commit(draft, generation);
    },
  };
}
