"use client";

import type { GameState, TurnPhase } from "@repo/types";
import { gamePathFromCode } from "@repo/shared";
import { ArrowLeft, Check, Copy, Link2, Loader2, Radio } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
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
}

const STATUS_CONFIG: Record<GameStatus, { label: string; className: string }> =
  {
    WAITING: {
      label: "Waiting for players",
      className: "border-amber-400/35 bg-amber-500/15 text-amber-100",
    },
    IN_PROGRESS: {
      label: "In progress",
      className: "border-emerald-400/35 bg-emerald-500/15 text-emerald-100",
    },
    FINISHED: {
      label: "Finished",
      className: "border-slate-400/30 bg-slate-500/15 text-slate-200",
    },
  };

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
}: GameRoomHeaderProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const statusConfig = STATUS_CONFIG[status];

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(gameCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Clipboard unavailable — ignore
    }
  }

  async function copyInviteLink() {
    const inviteUrl = `${window.location.origin}${gamePathFromCode(gameCode)}`;

    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Clipboard unavailable — ignore
    }
  }

  return (
    <header className="space-y-3">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/15 bg-emerald-950/40 px-2.5 py-1.5 text-xs font-medium text-emerald-200/80 transition hover:border-emerald-400/30 hover:bg-emerald-950/70 hover:text-emerald-50"
      >
        <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
        Home
      </Link>

      <div className="flex flex-col gap-2">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void copyCode()}
              className="group inline-flex items-center gap-2 rounded-xl border border-emerald-400/25 bg-emerald-950/60 px-3 py-2 transition hover:border-emerald-400/40 hover:bg-emerald-950/80"
              title="Copy game code"
            >
              <span className="font-display text-2xl font-bold tracking-[0.18em] text-white sm:text-3xl">
                {gameCode}
              </span>
              {copiedCode ? (
                <Check className="h-4 w-4 text-emerald-400" />
              ) : (
                <Copy className="h-4 w-4 text-emerald-300/50 transition group-hover:text-emerald-200" />
              )}
            </button>
            <button
              type="button"
              onClick={() => void copyInviteLink()}
              className="group inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/25 bg-emerald-950/60 px-3 py-2 text-sm font-medium text-emerald-100 transition hover:border-emerald-400/40 hover:bg-emerald-950/80"
              title="Copy invite link"
            >
              <Link2 className="h-4 w-4 text-emerald-300/70 transition group-hover:text-emerald-200" />
              {copiedLink ? "Link copied" : "Copy invite link"}
              {copiedLink ? (
                <Check className="h-4 w-4 text-emerald-400" />
              ) : null}
            </button>
            <span
              className={`rounded-full border px-2.5 py-1 text-xs font-medium ${statusConfig.className}`}
            >
              {statusConfig.label}
            </span>
          </div>

          {state && status !== "FINISHED" ? (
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
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <SyncStatus
            socketEnabled={socketEnabled}
            connected={connected}
            roomJoined={roomJoined}
          />
          <SoundMuteToggle />
          {status === "WAITING" ? (
            <span className="text-xs text-emerald-200/55">
              Share the code or invite link so friends can join
            </span>
          ) : null}
        </div>
      </div>
    </header>
  );
}
