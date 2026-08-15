interface PlayerPawnProps {
  color: string;
  label?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
  /** Emphasize the local player's token. */
  isLocal?: boolean;
  /** Emphasize whose turn it is. */
  isTurn?: boolean;
}

const SIZES = {
  sm: { width: 14, height: 20 },
  md: { width: 20, height: 29 },
  lg: { width: 24, height: 35 },
} as const;

/**
 * Classic board-game pawn: wide base, tapered body, round head.
 */
export function PlayerPawn({
  color,
  label,
  size = "sm",
  className = "",
  isLocal = false,
  isTurn = false,
}: PlayerPawnProps) {
  const { width, height } = SIZES[size];
  const stroke = isLocal ? "#FFFCF3" : "#1c1a24";
  const strokeWidth = isLocal ? 1.6 : 1.1;

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center ${
        isTurn ? "animate-pulse" : ""
      } ${className}`}
      title={label}
      aria-label={label ? `Player ${label}` : "Player pawn"}
      style={
        isTurn
          ? {
              filter:
                "drop-shadow(0 0 4px rgba(245,183,0,0.85)) drop-shadow(0 2px 3px rgba(28,26,36,0.5))",
            }
          : {
              filter: "drop-shadow(0 2px 3px rgba(28,26,36,0.55))",
            }
      }
    >
      <svg viewBox="0 0 24 32" width={width} height={height} aria-hidden>
        <ellipse cx="12" cy="30" rx="9" ry="2.2" fill="rgba(28,26,36,0.25)" />

        <ellipse
          cx="12"
          cy="26.5"
          rx="9.5"
          ry="3.2"
          fill={color}
          stroke={stroke}
          strokeWidth={strokeWidth}
        />
        <ellipse
          cx="12"
          cy="25.5"
          rx="7"
          ry="2"
          fill={color}
          stroke="#1c1a24"
          strokeWidth="0.8"
        />

        <path
          d="M7.5 25 C7.5 20 9 15 12 12 C15 15 16.5 20 16.5 25 Z"
          fill={color}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinejoin="round"
        />

        <rect
          x="10.5"
          y="10.5"
          width="3"
          height="3.5"
          rx="0.5"
          fill={color}
          stroke="#1c1a24"
          strokeWidth="0.6"
        />

        <circle
          cx="12"
          cy="7"
          r="5"
          fill={color}
          stroke={stroke}
          strokeWidth={strokeWidth}
        />

        {isLocal ? (
          <circle
            cx="12"
            cy="7"
            r="6.2"
            fill="none"
            stroke="#FFFCF3"
            strokeWidth="1.2"
            opacity="0.95"
          />
        ) : null}

        <ellipse
          cx="10.2"
          cy="5.5"
          rx="1.8"
          ry="1.2"
          fill="rgba(255,255,255,0.45)"
        />
      </svg>
    </span>
  );
}

export function JailBars() {
  return (
    <svg
      viewBox="0 0 38 42"
      className="pointer-events-none absolute inset-0 h-full w-full"
      aria-hidden
      preserveAspectRatio="none"
    >
      <rect
        x="3"
        y="2.2"
        width="32"
        height="3.4"
        rx="0.8"
        fill="#e8dcc8"
        stroke="#1c1a24"
        strokeWidth="0.75"
      />
      {[8, 15.5, 23, 30.5].map((x) => (
        <g key={x}>
          <rect
            x={x}
            y="4.8"
            width="2.5"
            height="32.2"
            rx="0.75"
            fill="#e8dcc8"
            stroke="#1c1a24"
            strokeWidth="0.7"
          />
          <rect
            x={x + 0.55}
            y="5.8"
            width="0.6"
            height="30"
            rx="0.25"
            fill="rgba(255,252,243,0.5)"
          />
        </g>
      ))}
      <rect
        x="3"
        y="36.2"
        width="32"
        height="3.4"
        rx="0.8"
        fill="#e8dcc8"
        stroke="#1c1a24"
        strokeWidth="0.75"
      />
    </svg>
  );
}
