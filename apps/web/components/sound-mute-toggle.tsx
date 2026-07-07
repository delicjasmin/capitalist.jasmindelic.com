"use client";

import { isGameMuted, setGameMuted } from "@/lib/game-sounds";
import { Volume2, VolumeX } from "lucide-react";
import { useEffect, useState } from "react";

interface SoundMuteToggleProps {
  className?: string;
}

export function SoundMuteToggle({ className }: SoundMuteToggleProps) {
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    setMuted(isGameMuted());
  }, []);

  return (
    <button
      type="button"
      onClick={() => {
        const next = !isGameMuted();
        setGameMuted(next);
        setMuted(next);
      }}
      className={
        className ??
        "inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/20 bg-emerald-950/50 px-2.5 py-1.5 text-xs font-medium text-emerald-200/80 transition hover:border-emerald-400/35 hover:bg-emerald-950/80 hover:text-emerald-50"
      }
      title={muted ? "Unmute game sounds" : "Mute game sounds"}
      aria-label={muted ? "Unmute game sounds" : "Mute game sounds"}
      aria-pressed={muted}
    >
      {muted ? (
        <VolumeX className="h-3.5 w-3.5" />
      ) : (
        <Volume2 className="h-3.5 w-3.5" />
      )}
      {muted ? "Muted" : "Sound on"}
    </button>
  );
}
