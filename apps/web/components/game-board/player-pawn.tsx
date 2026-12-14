import { getPlayerColor } from "./board-layout";

interface PlayerPawnProps {
  seat: number;
  label?: string;
  size?: keyof typeof SIZES;
  /** Emphasize whose turn it is. */
  isTurn?: boolean;
}

const SIZES = {
  xs: "size-4",
  sm: "size-6",
  md: "size-8",
  tile: "size-full",
} as const;

const FIGURES = [
  {
    name: "Rocket",
    outline: "M4 17 10 11 14 11Q20 3 29 3Q29 12 21 18L21 22 15 28 14 22 10 18Z",
    detail: (
      <>
        <path
          d="M11 21Q5 20 3 29Q12 27 11 21Z"
          fill="#ffbf24"
          stroke="#211e30"
          strokeWidth="1.8"
        />
        <path d="M15 20Q23 17 28 7Q26 16 17 22Z" fill="#9f1239" />
        <circle
          cx="21"
          cy="11"
          r="3.5"
          fill="#d7f6ff"
          stroke="#211e30"
          strokeWidth="2"
        />
        <path d="m12 16 4-4" stroke="white" strokeWidth="2" />
      </>
    ),
  },
  {
    name: "Diamond",
    outline: "M3 12 9 5H23L29 12 16 28Z",
    detail: (
      <>
        <path d="M4 12 9 6H22L12 12Z" fill="#b9f4ff" />
        <path d="M11 12H21L16 26Z" fill="#60dcff" />
        <path d="M21 12H28L16 27Z" fill="#0765be" />
        <path
          d="M4 12H28M16 27 10 12 16 5 22 12 16 27"
          fill="none"
          stroke="#172554"
          strokeWidth="1.5"
        />
      </>
    ),
  },
  {
    name: "Crown",
    outline: "M3 8 11 14 16 4 21 14 29 8 26 26H6Z",
    detail: (
      <>
        <path d="M5 12 8 20H25L27 12 21 17 16 8 11 17Z" fill="#ffe578" />
        <path d="M6 21H26" stroke="#211e30" strokeWidth="2" />
        <path d="m16 13 2.5 3-2.5 3-2.5-3Z" fill="#9a3412" />
      </>
    ),
  },
  {
    name: "Lightning bolt",
    outline: "M15 3H26L19 13H28L9 29 13 18H4Z",
    detail: (
      <>
        <path d="M16 5H22L9 16Z" fill="#e9d5ff" />
        <path d="M13 23 19 15H24Z" fill="#5725b9" />
      </>
    ),
  },
  {
    name: "Money bag",
    outline: "M12 10 8 4Q12 2 16 4T24 4L20 10C32 20 30 29 16 29S0 20 12 10Z",
    detail: (
      <>
        <path d="M7 23Q16 30 26 20Q25 28 15 28Q8 28 7 23Z" fill="#046348" />
        <path d="M11 10H21" stroke="#211e30" strokeWidth="3" />
        <path
          d="M19 16C12 13 11 19 16 19.5S20 26 13 23M16 14V25"
          fill="none"
          stroke="white"
          strokeWidth="2.2"
        />
      </>
    ),
  },
  {
    name: "Star",
    outline: "M16 3 20 11 29 12 22.5 19 24 28 16 23.5 8 28 9.5 19 3 12 12 11Z",
    detail: (
      <>
        <path d="M16 6 16 16 6 13 13 12Z" fill="#ffdd99" />
        <path d="M16 16 22 26 16 22 10 26Z" fill="#d65310" />
        <path d="M16 16 26 13 21 18Z" fill="#fff2c3" />
      </>
    ),
  },
] as const;

export function PlayerPawn({
  seat,
  label,
  size = "md",
  isTurn = false,
}: PlayerPawnProps) {
  const figure = FIGURES[seat % FIGURES.length] ?? FIGURES[0];
  const title = label ? `${label} · ${figure.name}` : figure.name;

  return (
    <span
      className={`relative inline-flex shrink-0 ${SIZES[size]} ${
        isTurn ? "drop-shadow-[0_0_3px_#ffba00]" : "drop-shadow-sm"
      }`}
      title={title}
      role="img"
      aria-label={title}
    >
      <svg
        viewBox="0 0 32 32"
        className="size-full"
        strokeLinejoin="round"
        strokeLinecap="round"
        aria-hidden
      >
        <path
          d={figure.outline}
          stroke={isTurn ? "#ffe67c" : "#fffcf3"}
          strokeWidth={4.5}
        />
        <path
          d={figure.outline}
          fill={getPlayerColor(seat)}
          stroke="#211e30"
          strokeWidth="2.4"
        />
        {figure.detail}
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
