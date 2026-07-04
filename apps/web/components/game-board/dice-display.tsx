interface DiceDisplayProps {
  roll: [number, number] | null;
  rolling?: boolean;
}

function DieFace({ value }: { value: number }) {
  const dots: Record<number, [number, number][]> = {
    1: [[12, 12]],
    2: [
      [8, 8],
      [16, 16],
    ],
    3: [
      [8, 8],
      [12, 12],
      [16, 16],
    ],
    4: [
      [8, 8],
      [16, 8],
      [8, 16],
      [16, 16],
    ],
    5: [
      [8, 8],
      [16, 8],
      [12, 12],
      [8, 16],
      [16, 16],
    ],
    6: [
      [8, 7],
      [16, 7],
      [8, 12],
      [16, 12],
      [8, 17],
      [16, 17],
    ],
  };

  const positions = dots[value] ?? dots[1]!;

  return (
    <svg viewBox="0 0 24 24" className="h-10 w-10 sm:h-12 sm:w-12">
      <rect
        x="2"
        y="2"
        width="20"
        height="20"
        rx="4"
        className="fill-white"
      />
      <rect
        x="2"
        y="2"
        width="20"
        height="20"
        rx="4"
        fill="none"
        stroke="rgba(15,23,42,0.2)"
        strokeWidth="1"
      />
      {positions.map(([cx, cy]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="2" fill="#0f172a" />
      ))}
    </svg>
  );
}

export function DiceDisplay({ roll, rolling }: DiceDisplayProps) {
  if (rolling) {
    return (
      <div className="flex items-center gap-2">
        <div className="h-10 w-10 animate-pulse rounded-lg bg-white/20 sm:h-12 sm:w-12" />
        <div className="h-10 w-10 animate-pulse rounded-lg bg-white/20 sm:h-12 sm:w-12" />
      </div>
    );
  }

  if (!roll) {
    return (
      <p className="text-sm text-emerald-200/50 italic">No roll yet</p>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <DieFace value={roll[0]} />
      <DieFace value={roll[1]} />
      <span className="text-lg font-semibold text-emerald-50">
        = {roll[0] + roll[1]}
      </span>
    </div>
  );
}
