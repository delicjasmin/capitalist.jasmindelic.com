"use client";

import type { RematchVotePublic } from "@repo/types";
import { REMATCH_WINDOW_MS } from "@repo/types";
import { Loader2, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";

function useCountdown(deadlineMs: number | null) {
  const [remainingMs, setRemainingMs] = useState(() =>
    deadlineMs ? Math.max(0, deadlineMs - Date.now()) : 0,
  );

  useEffect(() => {
    if (!deadlineMs) {
      setRemainingMs(0);
      return;
    }

    const tick = () => {
      setRemainingMs(Math.max(0, deadlineMs - Date.now()));
    };

    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [deadlineMs]);

  return remainingMs;
}

function formatSeconds(ms: number) {
  return Math.ceil(ms / 1000);
}

interface RematchVoteOverlayProps {
  vote: RematchVotePublic;
  sessionUserId: string;
  playerNames: Map<string, string>;
  onVoteYes: () => void;
  voting: boolean;
  onExpired: () => void;
}

export function RematchVoteOverlay({
  vote,
  sessionUserId,
  playerNames,
  onVoteYes,
  voting,
  onExpired,
}: RematchVoteOverlayProps) {
  const remainingMs = useCountdown(vote.expiresAtMs);
  const hasVoted = vote.yesVoterIds.includes(sessionUserId);
  const initiatorName = playerNames.get(vote.initiatorId) ?? "A player";
  const expiredRef = useRef(false);

  useEffect(() => {
    expiredRef.current = false;
  }, [vote.expiresAtMs, vote.startedAtMs]);

  useEffect(() => {
    if (remainingMs > 0 || expiredRef.current) {
      return;
    }
    expiredRef.current = true;
    onExpired();
  }, [remainingMs, onExpired]);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-4 sm:bottom-6">
      <div className="pointer-events-auto w-full max-w-md rounded-2xl border border-sky-400/35 bg-emerald-950/95 px-4 py-3 shadow-xl shadow-black/40 backdrop-blur-sm">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 rounded-lg border border-sky-400/30 bg-sky-500/15 p-2">
            <RotateCcw className="h-4 w-4 text-sky-200" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-sky-50">Rematch vote</p>
            <p className="mt-0.5 text-xs text-emerald-200/75">
              {initiatorName} wants a rematch. {vote.yesVoterIds.length}/
              {vote.neededYes} yes — needs everyone.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-emerald-400/25 bg-emerald-900/50 px-2.5 py-1 text-xs font-medium tabular-nums text-emerald-100">
                {formatSeconds(remainingMs)}s left
              </span>
              {hasVoted ? (
                <span className="text-xs text-emerald-300/80">
                  You voted yes
                </span>
              ) : (
                <button
                  type="button"
                  onClick={onVoteYes}
                  disabled={voting}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-500/20 px-3 py-1.5 text-xs font-semibold text-sky-50 transition hover:bg-sky-500/30 disabled:opacity-60"
                >
                  {voting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : null}
                  Yes, rematch
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function isClientRematchEligible(options: {
  isMember: boolean;
  status: string;
  finishedAt: string | null | undefined;
  rematchConsumedAt: string | null | undefined;
}): boolean {
  if (!options.isMember || options.status !== "FINISHED") {
    return false;
  }
  if (options.rematchConsumedAt) {
    return false;
  }
  if (!options.finishedAt) {
    return false;
  }
  const finishedMs = Date.parse(options.finishedAt);
  if (Number.isNaN(finishedMs)) {
    return false;
  }
  return Date.now() - finishedMs <= REMATCH_WINDOW_MS;
}
