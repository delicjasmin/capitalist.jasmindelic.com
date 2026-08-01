"use client";

import type { GiveUpVotePublic, GiveUpVoteStatus, GameState } from "@repo/types";
import { GIVE_UP_COOLDOWN_SECONDS } from "@repo/types";
import { Flag, Loader2 } from "lucide-react";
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

interface GiveUpVoteOverlayProps {
  vote: GiveUpVotePublic;
  sessionUserId: string;
  playerNames: Map<string, string>;
  onVoteYes: () => void;
  voting: boolean;
  onExpired: () => void;
}

export function GiveUpVoteOverlay({
  vote,
  sessionUserId,
  playerNames,
  onVoteYes,
  voting,
  onExpired,
}: GiveUpVoteOverlayProps) {
  const remainingMs = useCountdown(vote.expiresAtMs);
  const hasVoted = vote.yesVoterIds.includes(sessionUserId);
  const initiatorName =
    playerNames.get(vote.initiatorId) ?? "A player";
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
      <div className="pointer-events-auto w-full max-w-md rounded-2xl border border-amber-400/35 bg-emerald-950/95 px-4 py-3 shadow-xl shadow-black/40 backdrop-blur-sm">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 rounded-lg border border-amber-400/30 bg-amber-500/15 p-2">
            <Flag className="h-4 w-4 text-amber-200" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-amber-50">
              Give-up vote
            </p>
            <p className="mt-0.5 text-xs text-emerald-200/75">
              {initiatorName} called it. {vote.yesVoterIds.length}/
              {vote.neededYes} yes — game ends if enough players concede.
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
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-50 transition hover:bg-amber-500/30 disabled:opacity-60"
                >
                  {voting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : null}
                  Yes, give up
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface GiveUpConfirmDialogProps {
  opponentName: string;
  onConfirm: () => void;
  onCancel: () => void;
  pending: boolean;
}

export function GiveUpConfirmDialog({
  opponentName,
  onConfirm,
  onCancel,
  pending,
}: GiveUpConfirmDialogProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 backdrop-blur-[2px]">
      <div className="w-full max-w-sm rounded-2xl border border-emerald-400/25 bg-emerald-950 p-5 shadow-2xl">
        <h2 className="text-lg font-semibold text-white">Give up?</h2>
        <p className="mt-2 text-sm text-emerald-200/80">
          With only two players left, this ends the game immediately.{" "}
          <span className="font-medium text-emerald-100">{opponentName}</span>{" "}
          will win.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={pending}
            className="rounded-lg border border-emerald-400/20 px-3 py-1.5 text-sm text-emerald-200/80 transition hover:bg-emerald-900/60 disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={pending}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/25 px-3 py-1.5 text-sm font-semibold text-amber-50 transition hover:bg-amber-500/35 disabled:opacity-60"
          >
            {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            End game
          </button>
        </div>
      </div>
    </div>
  );
}

export function applyLocalGiveUpExpiry(
  status: GiveUpVoteStatus,
): GiveUpVoteStatus {
  if (!status.vote) {
    return status;
  }

  if (Date.now() <= status.vote.expiresAtMs) {
    return status;
  }

  return {
    vote: null,
    cooldownUntilMs: Date.now() + GIVE_UP_COOLDOWN_SECONDS * 1000,
  };
}

export function canCallGiveUp(
  status: GiveUpVoteStatus,
  state: GameState | null,
  sessionUserId: string,
): boolean {
  if (!state || state.phase === "finished") {
    return false;
  }

  const me = state.players.find((player) => player.playerId === sessionUserId);
  if (!me || me.bankrupt) {
    return false;
  }

  if (status.vote) {
    return false;
  }

  if (status.cooldownUntilMs && status.cooldownUntilMs > Date.now()) {
    return false;
  }

  const active = state.players.filter((player) => !player.bankrupt);
  return active.length >= 2;
}

export function getGiveUpOpponentName(
  state: GameState,
  sessionUserId: string,
  playerNames: Map<string, string>,
): string | null {
  const active = state.players.filter((player) => !player.bankrupt);
  if (active.length !== 2) {
    return null;
  }

  const opponent = active.find((player) => player.playerId !== sessionUserId);
  if (!opponent) {
    return null;
  }

  return playerNames.get(opponent.playerId) ?? "your opponent";
}
