interface PlayerPawnProps {
  color: string;
  label?: string;
  size?: "sm" | "md";
  className?: string;
}

export function PlayerPawn({
  color,
  label,
  size = "sm",
  className = "",
}: PlayerPawnProps) {
  const dim = size === "sm" ? "h-3.5 w-3.5" : "h-5 w-5";

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center ${className}`}
      title={label}
    >
      <svg
        viewBox="0 0 24 32"
        className={`${dim} drop-shadow-sm`}
        aria-hidden
      >
        <path
          d="M12 2C8.5 2 6 4.8 6 8c0 4.5 6 14 6 14s6-9.5 6-14c0-3.2-2.5-6-6-6z"
          fill={color}
          stroke="rgba(255,255,255,0.85)"
          strokeWidth="1.5"
        />
        <circle cx="12" cy="8" r="2.5" fill="rgba(255,255,255,0.35)" />
      </svg>
    </span>
  );
}
