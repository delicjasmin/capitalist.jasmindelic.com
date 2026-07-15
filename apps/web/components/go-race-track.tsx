"use client";

import type { RaceColor } from "@repo/types";

const LANE_TOPS = ["26%", "50%", "74%"] as const;

const CAR_STYLE: Record<
  RaceColor,
  { body: string; accent: string; dark: string; label: string }
> = {
  red: {
    body: "#dc2626",
    accent: "#fecaca",
    dark: "#7f1d1d",
    label: "Red",
  },
  blue: {
    body: "#2563eb",
    accent: "#bfdbfe",
    dark: "#1e3a8a",
    label: "Blue",
  },
  green: {
    body: "#16a34a",
    accent: "#bbf7d0",
    dark: "#14532d",
    label: "Green",
  },
};

/** How far behind the winner each color finishes (0–1 scale of track distance). */
const LOSER_FINISH_LAG: Record<RaceColor, number> = {
  red: 0.14,
  blue: 0.22,
  green: 0.18,
};

function easeInCubic(t: number): number {
  const clamped = Math.min(1, Math.max(0, t));
  return clamped * clamped * clamped;
}

export function getRaceCarLeftPercent(
  color: RaceColor,
  winnerColor: RaceColor,
  progress: number,
): number {
  const startLeft = 88;
  const finishLeft = 6;
  const distance = startLeft - finishLeft;
  const eased = easeInCubic(progress);

  if (color === winnerColor) {
    return startLeft - distance * eased;
  }

  const lag = LOSER_FINISH_LAG[color];
  const loserEased = eased * (1 - lag);
  return startLeft - distance * loserEased;
}

export function RaceCarIcon({
  color,
  className,
  glow,
}: {
  color: RaceColor;
  className?: string;
  glow?: boolean;
}) {
  const style = CAR_STYLE[color];

  return (
    <svg
      viewBox="0 0 100 48"
      className={className}
      aria-hidden
      style={
        glow
          ? { filter: "drop-shadow(0 0 6px rgba(251, 191, 36, 0.85))" }
          : undefined
      }
    >
      {/* Front wing */}
      <path
        d="M4 10 H22 L20 14 H6 Z"
        fill={style.accent}
        stroke={style.dark}
        strokeWidth="0.7"
      />
      <path
        d="M4 38 H22 L20 34 H6 Z"
        fill={style.accent}
        stroke={style.dark}
        strokeWidth="0.7"
      />
      <rect
        x="8"
        y="14"
        width="10"
        height="20"
        rx="1"
        fill={style.dark}
        opacity="0.35"
      />
      <path
        d="M6 18 H18 M6 24 H18 M6 30 H18"
        stroke={style.dark}
        strokeWidth="0.5"
      />

      {/* Nose */}
      <path
        d="M18 20 L6 22.5 L6 25.5 L18 28 Z"
        fill={style.body}
        stroke={style.dark}
        strokeWidth="0.8"
      />

      {/* Front tires */}
      <rect x="20" y="4" width="14" height="8" rx="2" fill="#111" />
      <rect x="22" y="5.5" width="10" height="5" rx="1" fill="#3f3f46" />
      <rect x="20" y="36" width="14" height="8" rx="2" fill="#111" />
      <rect x="22" y="37.5" width="10" height="5" rx="1" fill="#3f3f46" />

      {/* Front suspension arms */}
      <path d="M26 12 L32 20" stroke={style.dark} strokeWidth="1.2" />
      <path d="M26 36 L32 28" stroke={style.dark} strokeWidth="1.2" />

      {/* Main chassis + sidepods */}
      <path
        d="M30 18
           L42 14
           L62 13
           L78 15
           L82 18
           L82 30
           L78 33
           L62 35
           L42 34
           L30 30
           Z"
        fill={style.body}
        stroke={style.dark}
        strokeWidth="1"
      />

      {/* Sidepod sculpt */}
      <path
        d="M44 15 C52 17, 68 17, 76 16 L76 18 L44 18 Z"
        fill={style.dark}
        opacity="0.25"
      />
      <path
        d="M44 33 C52 31, 68 31, 76 32 L76 30 L44 30 Z"
        fill={style.dark}
        opacity="0.25"
      />

      {/* Cockpit / halo */}
      <ellipse cx="48" cy="24" rx="9" ry="6.5" fill={style.dark} />
      <ellipse cx="47" cy="24" rx="6" ry="4.5" fill="#0f172a" />
      <path
        d="M41 24 H54"
        stroke={style.accent}
        strokeWidth="1.4"
        strokeLinecap="round"
      />

      {/* Engine cover stripe */}
      <path
        d="M56 20 L74 19.5 L74 28.5 L56 28 Z"
        fill={style.accent}
        opacity="0.55"
      />

      {/* Rear tires (wider) */}
      <rect x="72" y="2" width="16" height="10" rx="2.5" fill="#111" />
      <rect x="74" y="3.5" width="12" height="7" rx="1.5" fill="#3f3f46" />
      <rect x="72" y="36" width="16" height="10" rx="2.5" fill="#111" />
      <rect x="74" y="37.5" width="12" height="7" rx="1.5" fill="#3f3f46" />

      {/* Rear suspension */}
      <path d="M78 12 L80 18" stroke={style.dark} strokeWidth="1.4" />
      <path d="M78 36 L80 30" stroke={style.dark} strokeWidth="1.4" />

      {/* Rear wing */}
      <rect
        x="88"
        y="12"
        width="8"
        height="24"
        rx="1"
        fill={style.accent}
        stroke={style.dark}
        strokeWidth="0.8"
      />
      <rect
        x="90"
        y="16"
        width="4"
        height="16"
        rx="0.5"
        fill={style.dark}
        opacity="0.4"
      />
      <path
        d="M86 20 H96 M86 24 H96 M86 28 H96"
        stroke={style.dark}
        strokeWidth="0.6"
      />

      {/* Wing endplates */}
      <rect x="87" y="10" width="10" height="3" rx="0.5" fill={style.dark} />
      <rect x="87" y="35" width="10" height="3" rx="0.5" fill={style.dark} />
    </svg>
  );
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
  return (
    <RaceCarIcon
      color={color}
      className="h-10 w-21"
      glow={atFinish && isWinner}
    />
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
  const frozen = clampedProgress >= 1;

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

      <div className="relative mx-3 mt-8 mb-3 h-36 overflow-hidden rounded-lg border-2 border-zinc-500 bg-zinc-600">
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
                atFinish={frozen && isWinner}
              />
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between px-4 pb-3 text-[10px] font-semibold tracking-wider text-emerald-100/80 uppercase">
        <span>Finish</span>
        <span>
          {frozen ? "Finish!" : `${Math.round(clampedProgress * 100)}%`}
        </span>
        <span>Start</span>
      </div>
    </div>
  );
}

export { CAR_STYLE as RACE_CAR_STYLE };
