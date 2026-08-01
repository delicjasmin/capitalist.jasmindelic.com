"use client";

import type { GameState, GiveUpVoteStatus, TurnPhase } from "@repo/types";
import { gamePathFromCode } from "@repo/shared";
import {
  ArrowLeft,
  Check,
  Copy,
  Flag,
  Link2,
  Loader2,
  Radio,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { canCallGiveUp } from "./give-up-vote";
import { TurnEventDisplay } from "./turn-event-display";
import { SoundMuteToggle } from "./sound-mute-toggle";

type GameStatus = "WAITING" | "IN_PROGRESS" | "FINISHED";

interface GameRoomHeaderProps {
  gameCode: string;
  status: GameStatus;
  state: GameState | null;
  playerNames: Map<string, string>;
  sessionUserId: string;
  phaseLabels: Record<TurnPhase, string>;
  socketEnabled: boolean;
  connected: boolean;
  roomJoined: boolean;
  giveUpStatus?: GiveUpVoteStatus;
  onCallGiveUp?: () => void;
  giveUpPending?: boolean;
}

function SyncStatus({
  socketEnabled,
  connected,
  roomJoined,
}: Pick<GameRoomHeaderProps, "socketEnabled" | "connected" | "roomJoined">) {
  if (!socketEnabled) {
    return null;
  }

  if (roomJoined) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-emerald-200/80">
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
        </span>
        Live sync
      </span>
    );
  }

  if (connected) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-amber-200/80">
        <Loader2 className="h-3 w-3 animate-spin" />
        Joining room…
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-emerald-200/50">
      <Radio className="h-3 w-3" />
      Connecting…
    </span>
  );
}

export function GameRoomHeader({
  gameCode,
  status,
  state,
  playerNames,
  sessionUserId,
  phaseLabels,
  socketEnabled,
  connected,
  roomJoined,
  giveUpStatus = { vote: null, cooldownUntilMs: null },
  onCallGiveUp,
  giveUpPending = false,
}: GameRoomHeaderProps) {
  const [copied, setCopied] = useState<"code" | "link" | null>(null);
  const [cooldownLabel, setCooldownLabel] = useState<string | null>(null);

  async function copyToClipboard(kind: "code" | "link") {
    const text =
      kind === "code"
        ? gameCode
        : `${window.location.origin}${gamePathFromCode(gameCode)}`;

    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      window.setTimeout(() => setCopied(null), 2000);
    } catch {
      // Clipboard unavailable — ignore
    }
  }

  useEffect(() => {
    const until = giveUpStatus.cooldownUntilMs;
    if (!until) {
      setCooldownLabel(null);
      return;
    }

    const tick = () => {
      const remaining = until - Date.now();
      if (remaining <= 0) {
        setCooldownLabel(null);
        return;
      }
      setCooldownLabel(`${Math.ceil(remaining / 1000)}s`);
    };

    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [giveUpStatus.cooldownUntilMs]);

  const buttonClassName =
    "inline-flex items-center gap-2 border font-medium text-emerald-200/80 transition hover:border-emerald-400/40 hover:bg-emerald-950/80 hover:text-emerald-50";

  const giveUpDisabled =
    giveUpPending ||
    !!giveUpStatus.vote ||
    (!!giveUpStatus.cooldownUntilMs &&
      giveUpStatus.cooldownUntilMs > Date.now()) ||
    !canCallGiveUp(giveUpStatus, state, sessionUserId);

  return (
    <header className="space-y-3">
      {status === "WAITING" && (
        <Link
          href="/"
          className={`${buttonClassName} rounded-lg border-emerald-400/15 bg-emerald-950/40 px-2.5 py-1.5 text-xs text-emerald-200/80`}
        >
          <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
          Home
        </Link>
      )}

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {status === "WAITING" ? (
            <>
              <button
                type="button"
                onClick={() => void copyToClipboard("code")}
                className={`${buttonClassName} group rounded-xl border-emerald-400/25 bg-emerald-950/60 px-3 py-2 text-sm text-emerald-100`}
                title="Copy game code"
              >
                <span className="font-display text-2xl font-bold tracking-[0.18em]">
                  {gameCode}
                </span>
                {copied === "code" ? (
                  <Check className="h-4 w-4 text-emerald-400" />
                ) : (
                  <Copy className="h-4 w-4 text-emerald-300/50 transition group-hover:text-emerald-200" />
                )}
              </button>
              <button
                type="button"
                onClick={() => void copyToClipboard("link")}
                className={`${buttonClassName} group rounded-xl border-emerald-400/25 bg-emerald-950/60 px-3 py-2 text-sm text-emerald-100`}
                title="Copy invite link"
              >
                <Link2 className="h-4 w-4 text-emerald-300/70 transition group-hover:text-emerald-200" />
                {copied === "link" ? "Link copied" : "Copy invite link"}
                {copied === "link" ? (
                  <Check className="h-4 w-4 text-emerald-400" />
                ) : null}
              </button>
              <span className="rounded-full border border-amber-400/35 bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-100">
                Waiting for players
              </span>
            </>
          ) : (
            <>
              {status === "FINISHED" ? (
                <Link
                  href="/"
                  className={`${buttonClassName} rounded-lg border-emerald-400/15 bg-emerald-950/40 px-2.5 py-1.5 text-xs text-emerald-200/80`}
                >
                  <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
                  Home
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={onCallGiveUp}
                  disabled={giveUpDisabled || !onCallGiveUp}
                  title={
                    cooldownLabel
                      ? `Give-up vote cooldown (${cooldownLabel})`
                      : giveUpStatus.vote
                        ? "A give-up vote is already open"
                        : "Call a give-up vote"
                  }
                  className={`${buttonClassName} rounded-lg border-amber-400/25 bg-amber-950/40 px-2.5 py-1.5 text-xs text-amber-100 disabled:cursor-not-allowed disabled:opacity-50`}
                >
                  {giveUpPending ? (
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                  ) : (
                    <Flag className="h-3.5 w-3.5 shrink-0" />
                  )}
                  {cooldownLabel
                    ? `Give up (${cooldownLabel})`
                    : "Give up"}
                </button>
              )}
              <SoundMuteToggle />
              <SyncStatus
                socketEnabled={socketEnabled}
                connected={connected}
                roomJoined={roomJoined}
              />
            </>
          )}
        </div>

        {state && status !== "FINISHED" && (
          <div className="w-full shrink-0 rounded-xl border border-emerald-400/20 bg-emerald-950/50 px-3 py-2.5 sm:w-44 sm:px-3.5 sm:py-2.5 sm:text-right">
            <p className="text-xs font-semibold tracking-wider text-emerald-300/70 uppercase">
              Turn {state.turnNumber}
            </p>
            <div className="hidden sm:block">
              <p className="mt-0.5 text-sm font-medium text-emerald-50">
                {phaseLabels[state.phase]}
              </p>
            </div>
            <TurnEventDisplay
              state={state}
              playerNames={playerNames}
              sessionUserId={sessionUserId}
              variant="compact"
            />
          </div>
        )}
      </div>
    </header>
  );
}
