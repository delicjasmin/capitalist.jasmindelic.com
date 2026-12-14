"use client";

import { estimateMoveAnimationMs } from "@/hooks/use-animated-player-positions";
import {
  playAuctionSound,
  playBidTurnSound,
  playBuyOfferSound,
  playCashSound,
  playConstructionSound,
  playDeconstructionSound,
  playGameEventSound,
  playGavelSound,
  playHotelSound,
  playJailSound,
  playLoseSound,
  playMortgagedSound,
  playOwnedSound,
  playPaymentMadeSound,
  playPaymentReceivedSound,
  playSuccessSound,
  playTaxSound,
  playTradeOfferSound,
  playTurnReminderSound,
  playTurnSound,
  playWinSound,
} from "@/lib/game-sounds";
import { getActiveActorId } from "@/lib/turn-event";
import { getSpace, BOARD_BY_ID } from "@repo/shared";
import type { GameEvent, GameEventType, GameState } from "@repo/types";
import { useEffect, useRef, useState } from "react";

const TRANSIENT_EVENT_MS = 2000;
const TRANSIENT_EVENT_TYPES = new Set<GameEventType>([
  "go_race_finished",
  "vault_robbery",
  "tax_bribe",
]);

/** True while a timed overlay should pause bots / hold the board. */
export function isHoldingGameEvent(event: GameEvent | null | undefined): boolean {
  if (!event || !TRANSIENT_EVENT_TYPES.has(event.type)) {
    return false;
  }
  // Failed bribes have no board card — only the success overlay holds.
  if (event.type === "tax_bribe" && event.caught !== false) {
    return false;
  }
  return true;
}

/** Landing-triggered events — hold until the pawn finishes walking. */
const DEFERRED_EVENT_TYPES = new Set<GameEventType>([
  "vault_robbery",
  "go_race_started",
]);

const BUILD_SOUND_DEBOUNCE_MS = 350;
const LANDING_PAYMENT_GAP_MS = 750;
const CARD_PAYMENT_GAP_MS = 600;
const TURN_REMINDER_MS = 10_000;

function isCardCashContext(
  state: GameState,
  prev: {
    pendingCardId: string | null;
    pendingCardPlayerId: string | null;
    phase: GameState["phase"] | null;
  },
): boolean {
  if (state.pendingCard || prev.pendingCardId) {
    return true;
  }

  if (state.resumePhase === "card_decision") {
    return true;
  }

  const debtReason = state.pendingDebtQueue[0]?.reason;
  return (
    debtReason === "card" ||
    (debtReason === "player_payment" &&
      (state.phase === "card_decision" || prev.phase === "card_decision"))
  );
}

function totalBuildingLevels(buildings: Record<string, number>): number {
  return Object.values(buildings).reduce((sum, level) => sum + level, 0);
}

function playOpponentPropertyLandingSound(
  state: GameState,
  spaceId: string,
): void {
  if (state.mortgaged[spaceId]) {
    playMortgagedSound();
    return;
  }

  const buildingLevel = state.buildings[spaceId] ?? 0;
  if (buildingLevel > 0) {
    playHotelSound();
    return;
  }
}

function schedule(fn: () => void, delayMs: number, bucket: number[]): void {
  if (delayMs <= 0) {
    fn();
    return;
  }
  bucket.push(window.setTimeout(fn, delayMs));
}

export function useGameEvents(
  state: GameState | null | undefined,
  sessionUserId?: string,
  isAnimating = false,
) {
  const syncedRef = useRef(false);
  const seenEventSeqRef = useRef<number | null>(null);
  const pendingPublishRef = useRef(false);
  const deferredEventRef = useRef<GameEvent | null>(null);
  const [activeEvent, setActiveEvent] = useState<GameEvent | null>(null);

  const snapshotRef = useRef<{
    phase: GameState["phase"] | null;
    pendingCardId: string | null;
    pendingCardPlayerId: string | null;
    auctionActive: boolean;
    activeBidderId: string | null;
    pendingSpaceId: string | null;
    pendingTradeToId: string | null;
    vaultPot: number | null;
    diceRoll: [number, number] | null;
    buildingsTotal: number | null;
    turnNumber: number | null;
    currentTurnPlayerId: string | null;
    winnerId: string | null;
    ownership: Record<string, string>;
    positions: Record<string, number>;
    jailed: Record<string, boolean>;
    cash: Record<string, number>;
    myBankrupt: boolean;
  }>({
    phase: null,
    pendingCardId: null,
    pendingCardPlayerId: null,
    auctionActive: false,
    activeBidderId: null,
    pendingSpaceId: null,
    pendingTradeToId: null,
    vaultPot: null,
    diceRoll: null,
    buildingsTotal: null,
    turnNumber: null,
    currentTurnPlayerId: null,
    winnerId: null,
    ownership: {},
    positions: {},
    jailed: {},
    cash: {},
    myBankrupt: false,
  });

  const constructionTimerRef = useRef<number | null>(null);
  const deconstructionTimerRef = useRef<number | null>(null);
  const reminderTimerRef = useRef<number | null>(null);
  const reminderEnabledRef = useRef(false);
  const reminderActivityRef = useRef(0);
  const playedSoundSeqRef = useRef<number | null>(null);
  const scheduleReminderTimerRef = useRef<() => void>(() => {});

  const eventSeq = state?.eventSeq ?? 0;
  const lastEvent = state?.lastEvent ?? null;

  const clearReminderTimer = () => {
    if (reminderTimerRef.current !== null) {
      window.clearTimeout(reminderTimerRef.current);
      reminderTimerRef.current = null;
    }
  };

  useEffect(() => {
    scheduleReminderTimerRef.current = () => {
      if (!reminderEnabledRef.current) {
        return;
      }

      clearReminderTimer();
      reminderTimerRef.current = window.setTimeout(() => {
        if (!reminderEnabledRef.current) {
          return;
        }
        playTurnReminderSound();
        scheduleReminderTimerRef.current();
      }, TURN_REMINDER_MS);
    };
  });

  useEffect(() => {
    return () => {
      if (constructionTimerRef.current !== null) {
        window.clearTimeout(constructionTimerRef.current);
      }
      if (deconstructionTimerRef.current !== null) {
        window.clearTimeout(deconstructionTimerRef.current);
      }
      clearReminderTimer();
    };
  }, []);

  // Seed snapshot on first state — skip historical SFX.
  useEffect(() => {
    if (!state || syncedRef.current) {
      return;
    }

    syncedRef.current = true;
    seenEventSeqRef.current = state.eventSeq;

    const positions: Record<string, number> = {};
    const jailed: Record<string, boolean> = {};
    const cash: Record<string, number> = {};
    for (const player of state.players) {
      positions[player.playerId] = player.position;
      jailed[player.playerId] = player.playerId in state.jail;
      cash[player.playerId] = player.cash;
    }

    snapshotRef.current = {
      phase: state.phase,
      pendingCardId: state.pendingCard?.cardId ?? null,
      pendingCardPlayerId: state.pendingCard?.playerId ?? null,
      auctionActive: !!state.auction,
      activeBidderId: state.auction?.activeBidderId ?? null,
      pendingSpaceId: state.pendingSpaceId,
      pendingTradeToId: state.pendingTrade?.toPlayerId ?? null,
      vaultPot: state.vaultPot,
      diceRoll: state.lastDiceRoll ? [...state.lastDiceRoll] : null,
      buildingsTotal: totalBuildingLevels(state.buildings),
      turnNumber: state.turnNumber,
      currentTurnPlayerId:
        state.players[state.currentTurnIndex]?.playerId ?? null,
      winnerId: state.winnerId,
      ownership: { ...state.ownership },
      positions,
      jailed,
      cash,
      myBankrupt:
        state.players.find((p) => p.playerId === sessionUserId)?.bankrupt ??
        false,
    };
  }, [state, sessionUserId]);

  useEffect(() => {
    if (!lastEvent || seenEventSeqRef.current === null) {
      return;
    }

    if (eventSeq > seenEventSeqRef.current) {
      seenEventSeqRef.current = eventSeq;
      if (DEFERRED_EVENT_TYPES.has(lastEvent.type) && isAnimating) {
        pendingPublishRef.current = false;
        deferredEventRef.current = lastEvent;
        return;
      }
      pendingPublishRef.current = true;
    } else if (!pendingPublishRef.current) {
      return;
    }

    const event = lastEvent;
    const timer = window.setTimeout(() => {
      pendingPublishRef.current = false;
      setActiveEvent(event);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [eventSeq, lastEvent, isAnimating]);

  // Flush landing events once the pawn has settled.
  useEffect(() => {
    if (isAnimating || !deferredEventRef.current) {
      return;
    }

    const event = deferredEventRef.current;
    const timer = window.setTimeout(() => {
      if (deferredEventRef.current?.seq === event.seq) {
        deferredEventRef.current = null;
      }
      pendingPublishRef.current = false;
      setActiveEvent(event);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [isAnimating]);

  useEffect(() => {
    if (!activeEvent) {
      return;
    }
    if (playedSoundSeqRef.current === activeEvent.seq) {
      return;
    }
    playedSoundSeqRef.current = activeEvent.seq;
    playGameEventSound(activeEvent, sessionUserId);
  }, [activeEvent, sessionUserId]);

  useEffect(() => {
    if (!state || !syncedRef.current) {
      return;
    }

    const prev = snapshotRef.current;
    const timers: number[] = [];
    const dice = state.lastDiceRoll;
    const diceSum = dice ? dice[0] + dice[1] : null;
    const buildingsTotal = totalBuildingLevels(state.buildings);
    const currentTurnPlayerId =
      state.players[state.currentTurnIndex]?.playerId ?? null;

    // Vault jackpot collect — wait until the pawn arrives on The Vault.
    if (prev.vaultPot !== null && state.vaultPot < prev.vaultPot) {
      const collector = state.players[state.currentTurnIndex];
      const delay = estimateMoveAnimationMs(
        collector ? prev.positions[collector.playerId] : undefined,
        collector?.position ?? 0,
        diceSum,
        false,
      );
      schedule(() => playCashSound(), delay, timers);
    }

    // Trade offer to me
    const tradeToId = state.pendingTrade?.toPlayerId ?? null;
    if (
      tradeToId &&
      tradeToId !== prev.pendingTradeToId &&
      tradeToId === sessionUserId
    ) {
      playTradeOfferSound();
    }

    const acquiredByMe =
      !!sessionUserId &&
      Object.entries(state.ownership).some(
        ([spaceId, ownerId]) =>
          ownerId === sessionUserId &&
          prev.ownership[spaceId] !== sessionUserId,
      );
    if (acquiredByMe) {
      playSuccessSound();
    }

    if (state.winnerId && state.winnerId !== prev.winnerId) {
      if (state.winnerId === sessionUserId) {
        playWinSound();
      }
    }
    if (sessionUserId) {
      const myBankrupt =
        state.players.find((p) => p.playerId === sessionUserId)?.bankrupt ??
        false;
      if (myBankrupt && !prev.myBankrupt) {
        playLoseSound();
      }
    }

    // Auction start
    const auctionActive = !!state.auction;
    if (auctionActive && !prev.auctionActive) {
      playAuctionSound();
    }

    // Bid turn
    const activeBidderId = state.auction?.activeBidderId ?? null;
    if (
      sessionUserId &&
      auctionActive &&
      activeBidderId === sessionUserId &&
      activeBidderId !== prev.activeBidderId
    ) {
      playBidTurnSound();
    }

    // Buy offer
    if (state.phase === "buy_decision" && prev.phase !== "buy_decision") {
      const mover = state.players[state.currentTurnIndex];
      const delay = estimateMoveAnimationMs(
        mover ? prev.positions[mover.playerId] : undefined,
        mover?.position ?? 0,
        diceSum,
        false,
      );
      schedule(() => playBuyOfferSound(), delay, timers);
    }

    // Card draw SFX is played by the pawn animator when arriving on the card space.
    const cardId = state.pendingCard?.cardId ?? null;
    const cardDrawerId =
      state.pendingCard?.playerId ?? prev.pendingCardPlayerId;
    const cardCashContext = isCardCashContext(state, prev);
    const cardJustDrawn = cardId !== null && cardId !== prev.pendingCardId;

    // Gavel — jail decision
    if (
      state.phase === "jail_decision" &&
      prev.phase !== "jail_decision" &&
      currentTurnPlayerId === sessionUserId
    ) {
      playGavelSound();
    }

    // Construction / deconstruction (debounced)
    if (prev.buildingsTotal !== null && buildingsTotal > prev.buildingsTotal) {
      if (constructionTimerRef.current !== null) {
        window.clearTimeout(constructionTimerRef.current);
      }
      constructionTimerRef.current = window.setTimeout(() => {
        playConstructionSound();
        constructionTimerRef.current = null;
      }, BUILD_SOUND_DEBOUNCE_MS);
    } else if (
      prev.buildingsTotal !== null &&
      buildingsTotal < prev.buildingsTotal
    ) {
      if (deconstructionTimerRef.current !== null) {
        window.clearTimeout(deconstructionTimerRef.current);
      }
      deconstructionTimerRef.current = window.setTimeout(() => {
        playDeconstructionSound();
        deconstructionTimerRef.current = null;
      }, BUILD_SOUND_DEBOUNCE_MS);
    }

    // Jail entry
    const rolledIntoJail =
      state.lastActionType === "roll_dice" ||
      state.lastActionType === "debug_roll_dice";
    for (const player of state.players) {
      const isJailed = player.playerId in state.jail;
      const wasJailed = prev.jailed[player.playerId] ?? false;
      if (isJailed && !wasJailed) {
        const delay = estimateMoveAnimationMs(
          prev.positions[player.playerId],
          player.position,
          diceSum,
          true,
          rolledIntoJail,
        );
        schedule(() => playJailSound(), delay, timers);
      }
    }

    // Landing SFX
    const pendingSpaceId = state.pendingSpaceId;
    if (
      pendingSpaceId &&
      pendingSpaceId !== prev.pendingSpaceId &&
      pendingSpaceId !== "audit-office"
    ) {
      const space = BOARD_BY_ID[pendingSpaceId];
      const lander =
        state.players.find((p) => {
          const prevPos = prev.positions[p.playerId];
          if (prevPos === undefined || prevPos === p.position) {
            return false;
          }
          try {
            return getSpace(p.position).id === pendingSpaceId;
          } catch {
            return false;
          }
        }) ?? state.players[state.currentTurnIndex];

      const newlyJailed = lander
        ? !(prev.jailed[lander.playerId] ?? false) &&
          lander.playerId in state.jail
        : false;
      const delay = estimateMoveAnimationMs(
        lander ? prev.positions[lander.playerId] : undefined,
        lander?.position ?? 0,
        diceSum,
        newlyJailed,
      );

      if (space?.kind === "tax") {
        if (sessionUserId === lander?.playerId) {
          schedule(() => playTaxSound(), delay, timers);
        }
      } else if (
        space &&
        (space.kind === "property" ||
          space.kind === "railroad" ||
          space.kind === "utility")
      ) {
        const ownerId = state.ownership[space.id];
        if (ownerId && lander && sessionUserId === lander.playerId) {
          if (ownerId === lander.playerId) {
            schedule(() => playOwnedSound(), delay, timers);
          } else {
            schedule(
              () => playOpponentPropertyLandingSound(state, space.id),
              delay,
              timers,
            );
          }
        }
      }
    }

    // Payments (peer transfer, tax/fine to vault, or bank purchase)
    if (sessionUserId) {
      const prevCash = prev.cash[sessionUserId];
      const myCash = state.players.find(
        (p) => p.playerId === sessionUserId,
      )?.cash;
      const buildingsChanged =
        prev.buildingsTotal !== null && buildingsTotal !== prev.buildingsTotal;
      const vaultDelta =
        prev.vaultPot !== null ? state.vaultPot - prev.vaultPot : 0;

      if (
        prevCash !== undefined &&
        myCash !== undefined &&
        myCash !== prevCash &&
        !buildingsChanged
      ) {
        const delta = myCash - prevCash;
        let peerMatchedLoss = false;
        let peerMatchedGain = false;

        for (const player of state.players) {
          if (player.playerId === sessionUserId) continue;
          const before = prev.cash[player.playerId];
          if (before === undefined) continue;
          const peerDelta = player.cash - before;
          if (delta < 0 && peerDelta === -delta) peerMatchedGain = true;
          if (delta > 0 && peerDelta === -delta) peerMatchedLoss = true;
        }

        const paidToVault = delta < 0 && vaultDelta === -delta;
        const boughtProperty = acquiredByMe && delta < 0;
        const jackpotCollect = delta > 0 && vaultDelta < 0;
        const cardBankPay =
          cardCashContext &&
          cardDrawerId === sessionUserId &&
          delta < 0 &&
          vaultDelta === 0 &&
          !peerMatchedGain &&
          !boughtProperty;
        const cardBankCollect =
          cardCashContext &&
          cardDrawerId === sessionUserId &&
          delta > 0 &&
          vaultDelta === 0 &&
          !peerMatchedLoss &&
          !jackpotCollect;
        // After pawn settles + landing SFX, then wait before payment SFX.
        let landingSettleMs = 0;
        for (const player of state.players) {
          const from = prev.positions[player.playerId];
          if (from !== undefined && from !== player.position) {
            const newlyJailed =
              !(prev.jailed[player.playerId] ?? false) &&
              player.playerId in state.jail;
            const rolledIntoJail =
              newlyJailed &&
              (state.lastActionType === "roll_dice" ||
                state.lastActionType === "debug_roll_dice");
            landingSettleMs = Math.max(
              landingSettleMs,
              estimateMoveAnimationMs(
                from,
                player.position,
                diceSum,
                newlyJailed,
                rolledIntoJail,
              ),
            );
          }
        }
        let paymentDelay = landingSettleMs + LANDING_PAYMENT_GAP_MS;
        if (
          cardCashContext &&
          cardJustDrawn &&
          cardDrawerId === sessionUserId
        ) {
          paymentDelay = Math.max(
            paymentDelay,
            landingSettleMs + CARD_PAYMENT_GAP_MS,
          );
        }

        if (
          (peerMatchedGain || paidToVault || boughtProperty || cardBankPay) &&
          delta < 0
        ) {
          schedule(() => playPaymentMadeSound(), paymentDelay, timers);
        }
        if (
          ((peerMatchedLoss && !jackpotCollect) || cardBankCollect) &&
          delta > 0
        ) {
          schedule(() => playPaymentReceivedSound(), paymentDelay, timers);
        }
      }
    }

    // Turn start
    if (
      sessionUserId &&
      currentTurnPlayerId === sessionUserId &&
      (state.turnNumber !== prev.turnNumber ||
        prev.currentTurnPlayerId !== sessionUserId) &&
      (state.phase === "roll" || state.phase === "jail_decision")
    ) {
      playTurnSound();
    }

    // Commit snapshot
    const positions: Record<string, number> = {};
    const jailed: Record<string, boolean> = {};
    const cash: Record<string, number> = {};
    for (const player of state.players) {
      positions[player.playerId] = player.position;
      jailed[player.playerId] = player.playerId in state.jail;
      cash[player.playerId] = player.cash;
    }

    snapshotRef.current = {
      phase: state.phase,
      pendingCardId: cardId,
      pendingCardPlayerId: cardDrawerId,
      auctionActive,
      activeBidderId,
      pendingSpaceId,
      pendingTradeToId: tradeToId,
      vaultPot: state.vaultPot,
      diceRoll: dice ? [dice[0], dice[1]] : null,
      buildingsTotal,
      turnNumber: state.turnNumber,
      currentTurnPlayerId,
      winnerId: state.winnerId,
      ownership: { ...state.ownership },
      positions,
      jailed,
      cash,
      myBankrupt:
        state.players.find((p) => p.playerId === sessionUserId)?.bankrupt ??
        false,
    };

    return () => {
      for (const id of timers) {
        window.clearTimeout(id);
      }
    };
  }, [state, sessionUserId]);

  // Turn reminder: repeat every 10s of physical inactivity while it's your turn.
  useEffect(() => {
    if (!state || !sessionUserId || !syncedRef.current) {
      reminderEnabledRef.current = false;
      clearReminderTimer();
      return;
    }

    const actorId = getActiveActorId(state);
    const actionable =
      actorId === sessionUserId &&
      state.phase !== "finished" &&
      state.phase !== "go_race" &&
      state.phase !== "go_race_betting";

    const wasEnabled = reminderEnabledRef.current;
    reminderEnabledRef.current = actionable;

    if (!actionable) {
      clearReminderTimer();
      return;
    }

    if (!wasEnabled) {
      scheduleReminderTimerRef.current();
    }
  }, [state, sessionUserId]);

  useEffect(() => {
    if (!sessionUserId) {
      return;
    }

    const resetIdleCountdown = () => {
      if (!reminderEnabledRef.current) {
        return;
      }
      scheduleReminderTimerRef.current();
    };

    const onContinuousActivity = () => {
      const now = Date.now();
      if (now - reminderActivityRef.current < 500) {
        return;
      }
      reminderActivityRef.current = now;
      resetIdleCountdown();
    };

    const discreteEvents = ["pointerdown", "keydown", "touchstart"] as const;
    const continuousEvents = ["mousemove", "wheel", "touchmove"] as const;

    for (const event of discreteEvents) {
      window.addEventListener(event, resetIdleCountdown, { passive: true });
    }
    for (const event of continuousEvents) {
      window.addEventListener(event, onContinuousActivity, { passive: true });
    }

    return () => {
      for (const event of discreteEvents) {
        window.removeEventListener(event, resetIdleCountdown);
      }
      for (const event of continuousEvents) {
        window.removeEventListener(event, onContinuousActivity);
      }
    };
  }, [sessionUserId]);

  useEffect(() => {
    if (!activeEvent) {
      return;
    }

    if (!TRANSIENT_EVENT_TYPES.has(activeEvent.type)) {
      return;
    }

    const dismissedSeq = activeEvent.seq;
    const timer = window.setTimeout(() => {
      setActiveEvent((current) =>
        current?.seq === dismissedSeq ? null : current,
      );
    }, TRANSIENT_EVENT_MS);

    return () => window.clearTimeout(timer);
  }, [activeEvent]);

  return {
    activeEvent,
  };
}
