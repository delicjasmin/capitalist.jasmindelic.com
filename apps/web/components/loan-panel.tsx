"use client";

import {
  getLoanBalance,
  loanBorrowRoom,
  loanCreditLimit,
} from "@repo/engine/loan";
import { loanInterestDue } from "@repo/shared";
import type { GameAction, GameState } from "@repo/types";
import { useEffect, useState } from "react";
import {
  BoardActionButton,
  type OverlayEntry,
} from "./game-board/board-overlay-shell";

interface UseLoanOverlayArgs {
  open: boolean;
  onClose: () => void;
  state: GameState;
  sessionUserId: string;
  isActionPending: boolean;
  isAnimating: boolean;
  canAct: boolean;
  dispatchAction: (action: GameAction) => Promise<void>;
}

function clampAmountText(amountText: string, max: number): string {
  if (amountText === "") {
    return "";
  }
  const parsed = Number.parseInt(amountText, 10);
  if (!Number.isFinite(parsed)) {
    return amountText;
  }
  if (parsed > max) {
    return max > 0 ? String(max) : "";
  }
  return amountText;
}

export function useLoanOverlay({
  open,
  onClose,
  state,
  sessionUserId,
  isActionPending,
  isAnimating,
  canAct,
  dispatchAction,
}: UseLoanOverlayArgs): OverlayEntry | null {
  const balance = getLoanBalance(state, sessionUserId);
  const room = loanBorrowRoom(state, sessionUserId);
  const limit = loanCreditLimit(state, sessionUserId);
  const player = state.players.find((p) => p.playerId === sessionUserId);
  const cash = player?.cash ?? 0;
  const maxRepay = Math.min(cash, balance);
  const interestPreview = loanInterestDue(balance);
  const locked = isActionPending || !canAct;

  const show = open && !isAnimating && canAct;
  const defaultMode =
    balance > 0 && room < 1 ? ("repay" as const) : ("borrow" as const);
  const defaultAmountText =
    defaultMode === "borrow"
      ? room > 0
        ? String(room)
        : ""
      : maxRepay > 0
        ? String(maxRepay)
        : "";

  const [draft, setDraft] = useState<{
    mode: "borrow" | "repay";
    amountText: string;
  } | null>(null);

  useEffect(() => {
    if (show) {
      return;
    }
    const timer = window.setTimeout(() => setDraft(null), 0);
    return () => window.clearTimeout(timer);
  }, [show]);

  const mode = draft?.mode ?? defaultMode;
  const amountText = draft?.amountText ?? defaultAmountText;

  const setMode = (nextMode: "borrow" | "repay") => {
    setDraft({
      mode: nextMode,
      amountText:
        nextMode === "borrow"
          ? room > 0
            ? String(room)
            : ""
          : maxRepay > 0
            ? String(maxRepay)
            : "",
    });
  };
  const setAmountText = (nextAmountText: string) => {
    setDraft({ mode, amountText: nextAmountText });
  };

  const maxForMode = mode === "borrow" ? room : maxRepay;
  const displayAmountText = clampAmountText(amountText, maxForMode);
  const amount = Number.parseInt(displayAmountText, 10);
  const parsedAmount = Number.isInteger(amount) && amount > 0 ? amount : 0;
  const canSubmit = !locked && parsedAmount > 0 && parsedAmount <= maxForMode;

  if (!show) {
    return null;
  }

  const subtitle =
    balance > 0
      ? `Outstanding $${balance} · room $${room}`
      : `Credit limit $${limit}`;

  return {
    key: "loan",
    title: "Bank loan",
    subtitle,
    tone: "paper",
    interaction: "blocking",
    footer: (
      <>
        <BoardActionButton
          label="Close"
          variant="secondary"
          disabled={isActionPending}
          onClick={onClose}
        />
        <BoardActionButton
          label={
            mode === "borrow"
              ? parsedAmount > 0
                ? `Borrow $${parsedAmount}`
                : "Borrow"
              : parsedAmount > 0
                ? `Repay $${parsedAmount}`
                : "Repay"
          }
          disabled={!canSubmit}
          onClick={() => {
            void dispatchAction(
              mode === "borrow"
                ? { type: "borrow_loan", amount: parsedAmount }
                : { type: "repay_loan", amount: parsedAmount },
            ).then(() => onClose());
          }}
        />
      </>
    ),
    body: (
      <div className="space-y-3">
        <div className="flex gap-1.5">
          <button
            type="button"
            disabled={locked || room < 1}
            onClick={() => setMode("borrow")}
            className={`flex-1 rounded-lg px-2 py-1.5 text-xs font-semibold transition disabled:opacity-40 ${
              mode === "borrow"
                ? "bg-ink text-white"
                : "border-ink/20 text-ink border bg-white"
            }`}
          >
            Borrow
          </button>
          <button
            type="button"
            disabled={locked || balance <= 0}
            onClick={() => setMode("repay")}
            className={`flex-1 rounded-lg px-2 py-1.5 text-xs font-semibold transition disabled:opacity-40 ${
              mode === "repay"
                ? "bg-ink text-white"
                : "border-ink/20 text-ink border bg-white"
            }`}
          >
            Repay
          </button>
        </div>

        <label className="flex items-center justify-center gap-2">
          <span className="font-display text-2xl font-black">$</span>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={maxForMode}
            step={1}
            value={displayAmountText}
            disabled={locked || maxForMode < 1}
            onChange={(event) => {
              const raw = event.target.value;
              if (raw === "") {
                setAmountText("");
                return;
              }
              const next = Number.parseInt(raw, 10);
              if (!Number.isFinite(next) || next < 0) {
                return;
              }
              setAmountText(String(Math.min(next, maxForMode)));
            }}
            className="border-ink/25 font-display w-28 rounded-lg border-2 bg-white px-2 py-1.5 text-center text-2xl font-black tabular-nums outline-none focus:border-ink/50 disabled:opacity-40"
          />
        </label>

        <p className="text-ink/65 text-center text-[0.7rem] leading-snug">
          {mode === "borrow" ? (
            room < 1 ? (
              <>No borrow room right now (limit ${limit}).</>
            ) : (
              <>
                Enter any amount up to ${room}. Passing PAYDAY takes 10%
                interest from salary.
              </>
            )
          ) : balance <= 0 ? (
            <>No outstanding loan.</>
          ) : (
            <>
              Outstanding ${balance}
              {interestPreview > 0
                ? ` · ~$${interestPreview}/PAYDAY interest`
                : ""}
              . Repay any amount up to ${maxRepay}.
            </>
          )}
        </p>
      </div>
    ),
  };
}
