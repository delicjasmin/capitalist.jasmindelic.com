import type { GameEvent, GameEventType } from "@repo/types";

const MUTE_STORAGE_KEY = "game-muted";

const EVENT_SOUND_PATHS: Partial<Record<GameEventType, string>> = {
  vault_robbery: "/sounds/thief.mp3",
  go_race_started: "/sounds/race.mp3",
};

function goRaceFinishedSoundPath(
  event: GameEvent,
  sessionUserId?: string,
): string | null {
  if (!sessionUserId || !event.winnerColor || !event.raceBets) {
    return null;
  }

  const bet = event.raceBets[sessionUserId];

  if (!bet || bet === "passed") {
    return null;
  }

  return bet.color === event.winnerColor
    ? "/sounds/cash.mp3"
    : "/sounds/wompwomp.mp3";
}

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

const reusedStepAudio = new Map<string, HTMLAudioElement>();

function playReusedSound(path: string): void {
  if (typeof window === "undefined" || isGameMuted()) {
    return;
  }

  let audio = reusedStepAudio.get(path);
  if (!audio) {
    audio = new Audio(path);
    reusedStepAudio.set(path, audio);
  }

  try {
    audio.currentTime = 0;
  } catch {
    // Ignore seek errors before the element is ready.
  }
  void audio.play().catch(() => {
    // Autoplay policies may block playback until user interaction.
  });
}

/** Play the sound for a server game event (session-aware for race results). */
export function playGameEventSound(
  event: GameEvent,
  sessionUserId?: string,
): void {
  if (event.type === "go_race_finished") {
    const path = goRaceFinishedSoundPath(event, sessionUserId);
    if (path) {
      playGameSound(path);
    }
    return;
  }

  if (event.type === "tax_bribe") {
    playGameSound(event.caught ? "/sounds/wompwomp.mp3" : "/sounds/cash.mp3");
    return;
  }

  const path = EVENT_SOUND_PATHS[event.type];

  if (path) {
    playGameSound(path);
  }
}

export function playDiceRollSound(): void {
  playGameSound("/sounds/dice-roll.mp3");
}

export function playMoveSound(): void {
  playReusedSound("/sounds/move.mp3");
}

export function playMoveEndSound(): void {
  playReusedSound("/sounds/move-end.mp3");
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

export function playWompWompSound(): void {
  playGameSound("/sounds/wompwomp.mp3");
}

export function playWinSound(): void {
  playGameSound("/sounds/win.mp3");
}

export function playLoseSound(): void {
  playGameSound("/sounds/lose.mp3");
}

export function playAuctionSound(): void {
  playGameSound("/sounds/auction.mp3");
}

export function playBidTurnSound(): void {
  playGameSound("/sounds/bid-turn.mp3");
}

export function playBuyOfferSound(): void {
  playGameSound("/sounds/buy-offer.mp3");
}

export function playCardDrawSound(): void {
  playGameSound("/sounds/card-draw.mp3");
}

export function playConstructionSound(): void {
  playGameSound("/sounds/construction.mp3");
}

export function playDeconstructionSound(): void {
  playGameSound("/sounds/deconstruction.mp3");
}

export function playGavelSound(): void {
  playGameSound("/sounds/gavel.mp3");
}

export function playHotelSound(): void {
  playGameSound("/sounds/hotel.mp3");
}

export function playJailSound(): void {
  playGameSound("/sounds/jail.mp3");
}

export function playMortgagedSound(): void {
  playGameSound("/sounds/mortgaged.mp3");
}

export function playOwnedSound(): void {
  playGameSound("/sounds/owned.mp3");
}

export function playPaymentMadeSound(): void {
  playGameSound("/sounds/payment-made.mp3");
}

export function playPaymentReceivedSound(): void {
  playGameSound("/sounds/payment-received.mp3");
}

export function playTaxSound(): void {
  playGameSound("/sounds/tax.mp3");
}

export function playTurnSound(): void {
  playGameSound("/sounds/turn.mp3");
}

export function playTurnReminderSound(): void {
  playGameSound("/sounds/turn-reminder.mp3");
}
