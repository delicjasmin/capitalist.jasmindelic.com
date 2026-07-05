import type { GameEventType } from "@repo/types";

const MUTE_STORAGE_KEY = "game-muted";

const EVENT_SOUND_PATHS: Partial<Record<GameEventType, string>> = {
  free_parking_robbery: "/sounds/thief.mp3",
  go_race_finished: "/sounds/cash.mp3",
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

let diceRollIndex = 0;

export function playDiceRollSound(): void {
  diceRollIndex = (diceRollIndex % 5) + 1;
  playGameSound(`/sounds/dice-roll${diceRollIndex}.mp3`);
}

export function playMoveSound(): void {
  playGameSound("/sounds/move.mp3");
}

export function playMoveEndSound(): void {
  playGameSound("/sounds/move-end.mp3");
}

export function playCashSound(): void {
  playGameSound("/sounds/cash.mp3");
}

export function playTradeOfferSound(): void {
  playGameSound("/sounds/trade-offer.mp3");
}

export function playSuccessSound(): void {
  playGameSound("/sounds/success.mp3");
}

export function playWinSound(): void {
  playGameSound("/sounds/win.mp3");
}

export function playLoseSound(): void {
  playGameSound("/sounds/lose.mp3");
}
