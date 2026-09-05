"use client";

import { Loader2, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { formatSeconds, useCountdown, useVoteExpiry } from "@/hooks/use-countdown";

interface VoteOverlayProps {
  title: string;
  description: ReactNode;
  yesLabel: string;
  accent: "amber" | "sky";
  icon: LucideIcon;
  zClassName: string;
  expiresAtMs: number;
  startedAtMs: number;
  hasVoted: boolean;
  voting: boolean;
  onVoteYes: () => void;
  onExpired: () => void;
}

const accentStyles = {
  amber: {
    panel: "border-amber-400/35",
    iconWrap: "border-amber-400/30 bg-amber-500/15",
    icon: "text-amber-200",
    title: "text-amber-50",
    button:
      "border-amber-400/40 bg-amber-500/20 text-amber-50 hover:bg-amber-500/30",
  },
  sky: {
    panel: "border-sky-400/35",
    iconWrap: "border-sky-400/30 bg-sky-500/15",
    icon: "text-sky-200",
    title: "text-sky-50",
    button:
      "border-sky-400/40 bg-sky-500/20 text-sky-50 hover:bg-sky-500/30",
  },
} as const;

export function VoteOverlay({
  title,
  description,
  yesLabel,
  accent,
  icon: Icon,
  zClassName,
  expiresAtMs,
  startedAtMs,
  hasVoted,
  voting,
  onVoteYes,
  onExpired,
}: VoteOverlayProps) {
  const remainingMs = useCountdown(expiresAtMs);
  useVoteExpiry(expiresAtMs, startedAtMs, remainingMs, onExpired);
  const styles = accentStyles[accent];

  return (
    <div
      className={`pointer-events-none fixed inset-x-0 bottom-4 ${zClassName} flex justify-center px-4 sm:bottom-6`}
    >
      <div
        className={`pointer-events-auto w-full max-w-md rounded-2xl border ${styles.panel} bg-emerald-950/95 px-4 py-3 shadow-xl shadow-black/40 backdrop-blur-sm`}
      >
        <div className="flex items-start gap-3">
          <div className={`mt-0.5 rounded-lg border ${styles.iconWrap} p-2`}>
            <Icon className={`h-4 w-4 ${styles.icon}`} />
          </div>
          <div className="min-w-0 flex-1">
            <p className={`text-sm font-semibold ${styles.title}`}>{title}</p>
            <p className="mt-0.5 text-xs text-emerald-200/75">{description}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-emerald-400/25 bg-emerald-900/50 px-2.5 py-1 text-xs font-medium tabular-nums text-emerald-100">
                {formatSeconds(remainingMs)}s left
              </span>
              {hasVoted ? (
                <span className="text-xs text-emerald-300/80">You voted yes</span>
              ) : (
                <button
                  type="button"
                  onClick={onVoteYes}
                  disabled={voting}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition disabled:opacity-60 ${styles.button}`}
                >
                  {voting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : null}
                  {yesLabel}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
