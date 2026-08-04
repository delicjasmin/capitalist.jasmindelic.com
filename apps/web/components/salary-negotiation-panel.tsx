"use client";

import {
  availableSalaryOffers,
  getSalaryOffer,
  MAX_SALARY_RAISE_PERCENT,
  paydaySalary,
  type SalaryOffer,
} from "@repo/shared";
import type { GameAction, GameState } from "@repo/types";
import { DICE_REVEAL_MS } from "@/hooks/use-animated-player-positions";
import { playSuccessSound, playWompWompSound } from "@/lib/game-sounds";
import { Check, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { DiceDisplay } from "./game-board/dice-display";
import {
  BoardActionButton,
  type OverlayEntry,
} from "./game-board/board-overlay-shell";

interface UseSalaryNegotiationOverlayArgs {
  state: GameState;
  sessionUserId: string;
  isActionPending: boolean;
  isAnimating: boolean;
  dispatchAction: (action: GameAction) => Promise<void>;
}

export function useSalaryNegotiationOverlay({
  state,
  sessionUserId,
  isActionPending,
  isAnimating,
  dispatchAction,
}: UseSalaryNegotiationOverlayArgs): OverlayEntry | null {
  const negotiation = state.salaryNegotiation;
  const isNegotiator = negotiation?.playerId === sessionUserId;
  const open =
    state.phase === "salary_negotiation" && !!negotiation && !isAnimating;
  const player = state.players.find(
    (p) => p.playerId === negotiation?.playerId,
  );
  const raisePercent = player?.salaryRaisePercent ?? 0;
  const currentSalary = paydaySalary(raisePercent);
  const room = Math.max(0, MAX_SALARY_RAISE_PERCENT - raisePercent);
  const offers = availableSalaryOffers(raisePercent);
  const selectedRaisePercent = negotiation?.selectedRaisePercent ?? null;
  const selectedOffer = selectedRaisePercent
    ? (getSalaryOffer(selectedRaisePercent) ?? null)
    : null;
  const hasServerResult =
    negotiation?.dice !== null && negotiation?.success !== null;
  const locked = isActionPending || !isNegotiator;

  const negotiationPhase = negotiation
    ? `${negotiation.playerId}-${negotiation.selectedRaisePercent ?? "none"}`
    : null;
  const resultKey =
    hasServerResult && negotiation?.dice
      ? `${negotiation.playerId}-${negotiation.dice[0]}-${negotiation.dice[1]}-${negotiation.success}`
      : null;
  const resultSuccess = negotiation?.success === true;

  const [rollPhase, setRollPhase] = useState<string | null>(null);
  const [revealedKey, setRevealedKey] = useState<string | null>(null);
  const playedOutcomeKeyRef = useRef<string | null>(null);

  const rolling =
    rollPhase !== null &&
    rollPhase === negotiationPhase &&
    !hasServerResult;
  const outcomeReady = resultKey !== null && revealedKey === resultKey;

  useEffect(() => {
    if (!resultKey) {
      playedOutcomeKeyRef.current = null;
      return;
    }

    const timer = window.setTimeout(() => {
      setRevealedKey(resultKey);

      if (playedOutcomeKeyRef.current === resultKey) {
        return;
      }
      playedOutcomeKeyRef.current = resultKey;

      if (resultSuccess) {
        playSuccessSound();
      } else {
        playWompWompSound();
      }
    }, DICE_REVEAL_MS);

    return () => window.clearTimeout(timer);
  }, [resultKey, resultSuccess]);

  const handleRoll = () => {
    if (locked || !selectedOffer || hasServerResult || rolling || !negotiationPhase) {
      return;
    }
    setRollPhase(negotiationPhase);
    void dispatchAction({ type: "roll_salary_negotiation" }).catch(() => {
      setRollPhase(null);
    });
  };

  const subtitle = outcomeReady
    ? negotiation?.success
      ? "Deal closed — salary upgraded."
      : "Board said no — try again next visit."
    : rolling || hasServerResult
      ? selectedOffer
        ? `Rolling · need ${selectedOffer.minDiceTotal}+ for +${selectedOffer.raisePercent}%`
        : "Rolling…"
      : `Your salary is currently $${currentSalary}.
      You're eligible for up to +${room}% more`;

  if (!open) {
    return null;
  }

  return {
    key: "salary",
    title: "Salary negotiation",
    subtitle,
    tone: "paper",
    interaction: "blocking",
    className: "border-gold/60 bg-linear-to-b from-[#FFF8E7] to-[#FFFCF3]",
    footer: outcomeReady ? (
      isNegotiator ? (
        <BoardActionButton
          label="Continue"
          disabled={isActionPending}
          onClick={() =>
            void dispatchAction({ type: "acknowledge_salary_negotiation" })
          }
        />
      ) : null
    ) : !isNegotiator ? (
      <p className="text-ink/55 w-full text-center text-xs">
        Waiting for their decision…
      </p>
    ) : null,
    body: (
      <div className="space-y-3">
        <div className="grid grid-cols-1 gap-1.5">
          {offers.map((offer) => (
            <OfferRow
              key={offer.raisePercent}
              offer={offer}
              raisePercent={raisePercent}
              selected={selectedRaisePercent === offer.raisePercent}
              disabled={locked || rolling}
              onSelect={() =>
                void dispatchAction({
                  type: "select_salary_offer",
                  raisePercent: offer.raisePercent,
                })
              }
            />
          ))}
        </div>

        {selectedOffer ? (
          <div className="border-gold/40 flex flex-col items-center gap-2 rounded-lg border bg-white/80 px-2 py-3 shadow-sm">
            <DiceDisplay
              roll={negotiation?.dice ?? null}
              rolling={rolling}
              canRoll={isNegotiator && !hasServerResult && !!selectedOffer}
              disabled={locked || hasServerResult || rolling}
              onRoll={handleRoll}
            />
            {outcomeReady && negotiation?.dice ? (
              <NegotiationOutcome
                success={negotiation.success === true}
                offer={selectedOffer}
                newSalary={currentSalary}
              />
            ) : !hasServerResult && !rolling ? (
              <p className="text-ink/70 text-center text-[0.7rem]">
                Roll the dice · need{" "}
                <span className="text-ink font-bold">
                  {selectedOffer.minDiceTotal}+
                </span>{" "}
                → salary{" "}
                <span className="font-bold text-emerald-700">
                  ${paydaySalary(raisePercent + selectedOffer.raisePercent)}
                </span>
              </p>
            ) : (
              <p className="text-ink/50 text-center text-[0.7rem]">Rolling…</p>
            )}
          </div>
        ) : null}
        {!selectedOffer ? (
          <p className="text-ink/55 text-center text-[0.7rem] leading-snug">
            Pick how hard to negotiate, then roll. Higher raises need higher
            totals. Caps at +{MAX_SALARY_RAISE_PERCENT}% of $200.
          </p>
        ) : null}
      </div>
    ),
  };
}

function OfferRow({
  offer,
  raisePercent,
  selected,
  disabled,
  onSelect,
}: {
  offer: SalaryOffer;
  raisePercent: number;
  selected: boolean;
  disabled: boolean;
  onSelect: () => void;
}) {
  const nextSalary = paydaySalary(raisePercent + offer.raisePercent);

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onSelect}
      className={`flex w-full items-center gap-2.5 rounded-lg border-2 px-2.5 py-2 text-left transition ${
        selected
          ? "border-gold bg-[#FFF3C4] shadow-[2px_2px_0_rgba(28,26,36,0.2)]"
          : "border-ink/10 hover:border-gold/50 bg-white/80 hover:bg-white"
      } disabled:opacity-50`}
    >
      <span
        className={`flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-md leading-none ${
          selected
            ? "bg-ink text-gold"
            : "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200"
        }`}
      >
        <span className="text-sm font-black tabular-nums">
          {offer.raisePercent}%
        </span>
        <span className="text-[0.55rem] font-semibold tracking-wide uppercase opacity-70">
          raise
        </span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-1.5 text-sm">
          <span className="font-black text-emerald-700">
            {offer.chanceLabel}
          </span>
          chance to win a
          <span className="font-black text-emerald-700">
            +{offer.raisePercent}% raise
          </span>
        </span>
        <span className="text-ink/55 mt-0.5 block truncate text-[0.65rem]">
          Roll {offer.minDiceTotal}+ · new salary ${nextSalary}
        </span>
      </span>
    </button>
  );
}

function NegotiationOutcome({
  success,
  offer,
  newSalary,
}: {
  success: boolean;
  offer: SalaryOffer | null;
  newSalary: number;
}) {
  return (
    <div className="flex flex-col items-center gap-2">
      <div
        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
          success
            ? "bg-emerald-100 text-emerald-800 ring-1 ring-emerald-300"
            : "bg-red-50 text-red-700 ring-1 ring-red-200"
        }`}
      >
        {success ? (
          <Check className="h-3.5 w-3.5" />
        ) : (
          <X className="h-3.5 w-3.5" />
        )}
        {success
          ? `${offer?.raisePercent}% raise approved. Salary now $${newSalary}`
          : "Raise declined"}
      </div>
    </div>
  );
}
