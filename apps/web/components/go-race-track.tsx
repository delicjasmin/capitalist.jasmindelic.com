"use client";

import type { RaceColor } from "@repo/types";

const LANE_TOPS = ["28%", "46%", "64%"] as const;

const CAR_STYLE: Record<
  RaceColor,
  { body: string; accent: string; label: string }
> = {
  red: { body: "#dc2626", accent: "#fca5a5", label: "Red" },
  blue: { body: "#2563eb", accent: "#93c5fd", label: "Blue" },
  green: { body: "#16a34a", accent: "#86efac", label: "Green" },
};

/** How far behind the winner each color finishes (0–1 scale of track distance). */
const LOSER_FINISH_LAG: Record<RaceColor, number> = {
  red: 0.14,
  blue: 0.22,
  green: 0.18,
};

function smoothstep(t: number): number {
  const clamped = Math.min(1, Math.max(0, t));
  return clamped * clamped * (3 - 2 * clamped);
}

export function getRaceCarLeftPercent(
  color: RaceColor,
  winnerColor: RaceColor,
  progress: number,
): number {
  const startLeft = 88;
  const finishLeft = 6;
  const distance = startLeft - finishLeft;
  const eased = smoothstep(progress);

  if (color === winnerColor) {
    return startLeft - distance * eased;
  }

  const lag = LOSER_FINISH_LAG[color];
  const loserEased = eased * (1 - lag);
  return startLeft - distance * loserEased;
}

function FormulaCar({
  color,
  isWinner,
  atFinish,
}: {
  color: RaceColor;
  isWinner: boolean;
  atFinish: boolean;
}) {
  const style = CAR_STYLE[color];

  return (
    <svg
      viewBox="0 0 80 28"
      className={`h-7 w-20 drop-shadow-md ${atFinish && isWinner ? "drop-shadow-[0_0_8px_rgba(251,191,36,0.8)]" : ""}`}
      aria-hidden
    >
      <ellipse cx="18" cy="22" rx="7" ry="4" fill="#111" />
      <ellipse cx="62" cy="22" rx="7" ry="4" fill="#111" />
      <path
        d="M8 18 L18 10 L52 8 L72 12 L74 18 L68 20 L12 20 Z"
        fill={style.body}
        stroke={style.accent}
        strokeWidth="1.5"
      />
      <path
        d="M24 10 L48 9 L58 12 L28 13 Z"
        fill={style.accent}
        opacity="0.85"
      />
      <rect x="52" y="6" width="14" height="5" rx="1" fill={style.accent} />
    </svg>
  );
}

interface GoRaceTrackProps {
  winnerColor: RaceColor;
  progress: number;
  colors?: RaceColor[];
}

export function GoRaceTrack({
  winnerColor,
  progress,
  colors = ["red", "blue", "green"],
}: GoRaceTrackProps) {
  const clampedProgress = Math.min(1, Math.max(0, progress));

  return (
    <div className="relative overflow-hidden rounded-xl border border-emerald-900/40 shadow-inner">
      <div className="absolute inset-0 bg-linear-to-b from-emerald-700 to-emerald-800" />

      <div className="absolute inset-x-0 top-0 flex h-8 items-end justify-center bg-linear-to-b from-emerald-600/80 to-transparent pb-0.5">
        <div className="flex gap-0.5 px-6">
          {Array.from({ length: 24 }).map((_, index) => (
            <span
              key={index}
              className="h-3 w-1 rounded-sm"
              style={{
                backgroundColor:
                  index % 3 === 0
                    ? "#fca5a5"
                    : index % 3 === 1
                      ? "#fde047"
                      : "#93c5fd",
              }}
            />
          ))}
        </div>
      </div>

      <div className="relative mx-3 mt-8 mb-3 h-28 overflow-hidden rounded-lg border-2 border-zinc-500 bg-zinc-600">
        <div className="absolute inset-0 bg-zinc-500" />
        <div className="absolute inset-y-2 left-[33%] w-px border-l border-dashed border-white/50" />
        <div className="absolute inset-y-2 left-[66%] w-px border-l border-dashed border-white/50" />

        <div className="absolute inset-y-0 right-0 flex w-14 items-center justify-center bg-white/90">
          <span className="rotate-90 text-[10px] font-bold tracking-widest text-zinc-500">
            START
          </span>
        </div>

        <div
          className="absolute inset-y-0 left-0 w-5"
          style={{
            backgroundImage:
              "repeating-conic-gradient(#111 0% 25%, #fff 0% 50%)",
            backgroundSize: "10px 10px",
          }}
        />

        {colors.map((color, laneIndex) => {
          const leftPercent = getRaceCarLeftPercent(
            color,
            winnerColor,
            clampedProgress,
          );
          const isWinner = color === winnerColor;

          return (
            <div
              key={color}
              className="absolute z-10 -translate-x-1/2 -translate-y-1/2 transition-none"
              style={{
                left: `${leftPercent}%`,
                top: LANE_TOPS[laneIndex] ?? "50%",
              }}
            >
              <FormulaCar
                color={color}
                isWinner={isWinner}
                atFinish={clampedProgress >= 0.98 && isWinner}
              />
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between px-4 pb-3 text-[10px] font-semibold tracking-wider text-emerald-100/80 uppercase">
        <span>Finish</span>
        <span>{Math.round(clampedProgress * 100)}%</span>
        <span>Start</span>
      </div>
    </div>
  );
}

export { CAR_STYLE as RACE_CAR_STYLE };
