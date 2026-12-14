"use client";

import { getActivePlayers } from "@repo/engine";
import type { GiveUpVoteStatus, GameState, VotePublic } from "@repo/types";
import { GIVE_UP_COOLDOWN_SECONDS } from "@repo/types";
import { Flag, Loader2 } from "lucide-react";
import { VoteOverlay } from "./vote-overlay";

interface GiveUpVoteOverlayProps {
  vote: VotePublic;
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
  const hasVoted = vote.yesVoterIds.includes(sessionUserId);
  const initiatorName = playerNames.get(vote.initiatorId) ?? "A player";

  return (
    <VoteOverlay
      title="Give-up vote"
      description={
        <>
          {initiatorName} called it. {vote.yesVoterIds.length}/{vote.neededYes}{" "}
          yes — game ends if enough players concede.
        </>
      }
      yesLabel="Yes, give up"
      accent="amber"
      icon={Flag}
      zClassName="z-60"
      expiresAtMs={vote.expiresAtMs}
      startedAtMs={vote.startedAtMs}
      hasVoted={hasVoted}
      voting={voting}
      onVoteYes={onVoteYes}
      onExpired={onExpired}
    />
  );
}

interface GiveUpConfirmDialogProps {
  opponentName?: string;
  title?: string;
  description?: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  pending: boolean;
}

export function GiveUpConfirmDialog({
  opponentName,
  title = "Give up?",
  description,
  confirmLabel = "End game",
  onConfirm,
  onCancel,
  pending,
}: GiveUpConfirmDialogProps) {
  return (
    <div className="fixed inset-0 z-70 flex items-center justify-center bg-black/60 px-4 backdrop-blur-[2px]">
      <div className="w-full max-w-sm rounded-2xl border border-emerald-400/25 bg-emerald-950 p-5 shadow-2xl">
        <h2 className="text-lg font-semibold text-white">{title}</h2>
        <p className="mt-2 text-sm text-emerald-200/80">
          {description ?? (
            <>
              With only two players left, this ends the game immediately.{" "}
              <span className="font-medium text-emerald-100">
                {opponentName}
              </span>{" "}
              will win.
            </>
          )}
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
            {confirmLabel}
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

  const active = getActivePlayers(state);
  return active.length >= 2;
}

export function getGiveUpOpponentName(
  state: GameState,
  sessionUserId: string,
  playerNames: Map<string, string>,
): string | null {
  const active = getActivePlayers(state);
  if (active.length !== 2) {
    return null;
  }

  const opponent = active.find((player) => player.playerId !== sessionUserId);
  if (!opponent) {
    return null;
  }

  return playerNames.get(opponent.playerId) ?? "your opponent";
}
