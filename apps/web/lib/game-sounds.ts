import type { GameEventType } from "@repo/types";

const MUTE_STORAGE_KEY = "game-muted";

const EVENT_SOUND_PATHS: Partial<Record<GameEventType, string>> = {
  free_parking_robbery: "/sounds/thief.mp3",
};

export function isGameMuted(): boolean {
  if (typeof window === "undefined") {
    return false;
  }

  return window.localStorage.getItem(MUTE_STORAGE_KEY) === "true";
}

export function setGameMuted(muted: boolean): void {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.setItem(MUTE_STORAGE_KEY, muted ? "true" : "false");
}

export function playGameSound(path: string): void {
  if (typeof window === "undefined" || isGameMuted()) {
    return;
  }

  const audio = new Audio(path);
  void audio.play().catch(() => {
    // Autoplay policies may block playback until user interaction.
  });
}

export function playGameEventSound(type: GameEventType): void {
  const path = EVENT_SOUND_PATHS[type];

  if (path) {
    playGameSound(path);
  }
}
