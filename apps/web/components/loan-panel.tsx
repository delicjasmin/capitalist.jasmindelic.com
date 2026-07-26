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
  BoardOverlayShell,
} from "./game-board/board-overlay-shell";

interface LoanPanelProps {
  open: boolean;
  onClose: () => void;
  state: GameState;
  sessionUserId: string;
  isActionPending: boolean;
  isAnimating: boolean;
  canAct: boolean;
  dispatchAction: (action: GameAction) => Promise<void>;
}

export function LoanPanel({
  open,
  onClose,
  state,
  sessionUserId,
  isActionPending,
  isAnimating,
  canAct,
  dispatchAction,
}: LoanPanelProps) {
  const balance = getLoanBalance(state, sessionUserId);
  const room = loanBorrowRoom(state, sessionUserId);
  const limit = loanCreditLimit(state, sessionUserId);
  const player = state.players.find((p) => p.playerId === sessionUserId);
  const cash = player?.cash ?? 0;
  const maxRepay = Math.min(cash, balance);
  const interestPreview = loanInterestDue(balance);
  const locked = isActionPending || !canAct;

  const [mode, setMode] = useState<"borrow" | "repay">("borrow");
  const [amountText, setAmountText] = useState("");

  useEffect(() => {
    if (!open) {
      return;
    }
    const nextMode = balance > 0 && room < 1 ? "repay" : "borrow";
    setMode(nextMode);
    if (nextMode === "borrow") {
      setAmountText(room > 0 ? String(room) : "");
    } else {
      setAmountText(maxRepay > 0 ? String(maxRepay) : "");
    }
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const max = mode === "borrow" ? room : maxRepay;
    const parsed = Number.parseInt(amountText, 10);
    if (!Number.isFinite(parsed)) {
      return;
    }
    if (parsed > max) {
      setAmountText(max > 0 ? String(max) : "");
    }
  }, [mode, room, maxRepay, open]);

  const amount = Number.parseInt(amountText, 10);
  const parsedAmount = Number.isInteger(amount) && amount > 0 ? amount : 0;
  const maxForMode = mode === "borrow" ? room : maxRepay;
  const canSubmit =
    !locked && parsedAmount > 0 && parsedAmount <= maxForMode;

  const subtitle =
    balance > 0
      ? `Outstanding $${balance} · room $${room}`
      : `Credit limit $${limit}`;

  return (
    <BoardOverlayShell
      open={open && !isAnimating}
      title="Bank loan"
      subtitle={subtitle}
      tone="paper"
      footer={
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
      }
    >
      <div className="space-y-3">
        <div className="flex gap-1.5">
          <button
            type="button"
            disabled={locked || room < 1}
            onClick={() => {
              setMode("borrow");
              setAmountText(room > 0 ? String(room) : "");
            }}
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
            onClick={() => {
              setMode("repay");
              setAmountText(maxRepay > 0 ? String(maxRepay) : "");
            }}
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
            value={amountText}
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

        {!canAct ? (
          <p className="text-ink/50 text-center text-[0.65rem]">
            Borrow and repay on your turn only.
          </p>
        ) : null}
      </div>
    </BoardOverlayShell>
  );
}
