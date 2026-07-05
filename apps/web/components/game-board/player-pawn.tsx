interface PlayerPawnProps {
  color: string;
  label?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const SIZES = {
  sm: { width: 14, height: 20 },
  md: { width: 18, height: 26 },
  lg: { width: 22, height: 32 },
} as const;

/**
 * Classic board-game pawn: wide base, tapered body, round head.
 */
export function PlayerPawn({
  color,
  label,
  size = "sm",
  className = "",
}: PlayerPawnProps) {
  const { width, height } = SIZES[size];

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center ${className}`}
      title={label}
      aria-label={label ? `Player ${label}` : "Player pawn"}
    >
      <svg
        viewBox="0 0 24 32"
        width={width}
        height={height}
        aria-hidden
        style={{ filter: "drop-shadow(0 2px 3px rgba(28,26,36,0.5))" }}
      >
        {/* Ground shadow */}
        <ellipse cx="12" cy="30" rx="9" ry="2.2" fill="rgba(28,26,36,0.25)" />

        {/* Base collar */}
        <ellipse cx="12" cy="26.5" rx="9.5" ry="3.2" fill={color} stroke="#1c1a24" strokeWidth="1" />
        <ellipse cx="12" cy="25.5" rx="7" ry="2" fill={color} stroke="#1c1a24" strokeWidth="0.8" />

        {/* Tapered body */}
        <path
          d="M7.5 25 C7.5 20 9 15 12 12 C15 15 16.5 20 16.5 25 Z"
          fill={color}
          stroke="#1c1a24"
          strokeWidth="1"
          strokeLinejoin="round"
        />

        {/* Neck */}
        <rect x="10.5" y="10.5" width="3" height="3.5" rx="0.5" fill={color} stroke="#1c1a24" strokeWidth="0.6" />

        {/* Head */}
        <circle cx="12" cy="7" r="5" fill={color} stroke="#1c1a24" strokeWidth="1.1" />

        {/* Highlight */}
        <ellipse cx="10.2" cy="5.5" rx="1.8" ry="1.2" fill="rgba(255,255,255,0.45)" />
      </svg>
    </span>
  );
}
