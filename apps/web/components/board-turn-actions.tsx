"use client";

import type { GameAction, GameEvent, GameState } from "@repo/types";
import { canRaiseCashForDebt } from "@repo/engine/debt";
import { BOARD_SPACES, taxBribeAmount } from "@repo/shared";
import { canResolvePendingCard } from "@/lib/turn-event";
import { useEffect, useState } from "react";
import { DiceIcon } from "./game-board/board-icons";
import {
  BoardActionButton,
  BoardOverlayShell,
} from "./game-board/board-overlay-shell";
import { PropertyDetailCard } from "./property-detail-card";
import { LoanPanel } from "./loan-panel";
import { SalaryNegotiationPanel } from "./salary-negotiation-panel";
import { TradeOfferPanel } from "./trade-offer-panel";

interface BoardTurnActionsProps {
  state: GameState;
  sessionUserId: string;
  playerNames: Map<string, string>;
  isMyTurn: boolean;
  isActionPending: boolean;
  isAnimating: boolean;
  activeEvent: GameEvent | null;
  loanOpen: boolean;
  onCloseLoan: () => void;
  canUseLoan: boolean;
  dispatchAction: (action: GameAction) => Promise<void>;
}

/** End-turn panel covering the turn + dice block. */
export function BoardEndTurnBand({
  open,
  isActionPending,
  dispatchAction,
}: {
  open: boolean;
  isActionPending: boolean;
  dispatchAction: (action: GameAction) => Promise<void>;
}) {
  return (
    <BoardOverlayShell
      open={open}
      title="End of turn"
      subtitle="Manage properties, then pass the dice."
      tone="paper"
      size="band"
      footer={
        <BoardActionButton
          label="End turn"
          disabled={isActionPending}
          onClick={() => void dispatchAction({ type: "end_turn" })}
        />
      }
    />
  );
}

export function BoardTurnActions({
  state,
  sessionUserId,
  playerNames,
  isMyTurn,
  isActionPending,
  isAnimating,
  activeEvent,
  loanOpen,
  onCloseLoan,
  canUseLoan,
  dispatchAction,
}: BoardTurnActionsProps) {
  const [bidAmount, setBidAmount] = useState(1);
  const [dismissThief, setDismissThief] = useState<number | null>(null);
  const [dismissTaxBribe, setDismissTaxBribe] = useState<number | null>(null);
  const myPlayer = state.players.find((p) => p.playerId === sessionUserId);
  const inJail = sessionUserId in state.jail;
  const jailCards = state.auditCards[sessionUserId];
  const actionsLocked = isActionPending || isAnimating;
  const landed = !isAnimating;
  const showJail =
    landed &&
    inJail &&
    isMyTurn &&
    (state.phase === "jail_decision" || state.phase === "roll") &&
    !!myPlayer &&
    !myPlayer.bankrupt;

  const pendingDebt = state.pendingDebtQueue[0];
  const isDebtTurn =
    state.phase === "debt_decision" && pendingDebt?.debtorId === sessionUserId;
  const showDebt = state.phase === "debt_decision" && !!pendingDebt;

  const pendingSpaceId = state.pendingSpaceId;
  const showBuy =
    landed &&
    isMyTurn &&
    state.phase === "buy_decision" &&
    !!pendingSpaceId &&
    !!myPlayer &&
    !myPlayer.bankrupt;

  const taxBribe = state.taxBribe;
  const showTaxDecision =
    landed &&
    state.phase === "tax_decision" &&
    !!taxBribe &&
    taxBribe.caught === null;
  const showTax =
    showTaxDecision &&
    isMyTurn &&
    taxBribe.playerId === sessionUserId &&
    !!myPlayer &&
    !myPlayer.bankrupt;
  const taxAmount = taxBribe?.taxAmount ?? 0;
  const bribeAmount = taxBribeAmount(taxAmount);
  const taxSpaceName =
    taxBribe &&
    (BOARD_SPACES.find((s) => s.id === taxBribe.spaceId)?.name ?? "Tax");

  const auction = state.auction;
  const isAuctionTurn =
    state.phase === "auction" && auction?.activeBidderId === sessionUserId;
  const showAuction = landed && state.phase === "auction" && !!auction;

  const isCardTurn = canResolvePendingCard(state, sessionUserId);
  const cardVisible =
    landed && state.phase === "card_decision" && !!state.pendingCard;

  const debtAmount = pendingDebt?.amount ?? 0;
  const needsToRaiseCash =
    isDebtTurn &&
    !!myPlayer &&
    myPlayer.cash < debtAmount &&
    canRaiseCashForDebt(state, sessionUserId);
  const debtPayLabel =
    isDebtTurn &&
    myPlayer &&
    myPlayer.cash < debtAmount &&
    !canRaiseCashForDebt(state, sessionUserId)
      ? "Declare bankruptcy"
      : `Pay $${debtAmount}`;

  useEffect(() => {
    if (auction) {
      setBidAmount(auction.highBid + 1);
    }
  }, [auction?.highBid, auction?.spaceId]);

  useEffect(() => {
    if (!cardVisible || !isCardTurn) {
      return;
    }

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Enter" && !actionsLocked) {
        event.preventDefault();
        void dispatchAction({ type: "acknowledge_card" });
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cardVisible, isCardTurn, actionsLocked, dispatchAction]);

  const buySpaceName =
    pendingSpaceId &&
    (BOARD_SPACES.find((s) => s.id === pendingSpaceId)?.name ?? "Property");

  return (
    <>
      <BoardOverlayShell
        open={
          !isAnimating &&
          activeEvent?.type === "vault_robbery" &&
          !!activeEvent.playerId &&
          activeEvent.seq !== dismissThief
        }
        title="The Vault"
        subtitle="A thief emptied the vault on someone."
        tone="amber"
        footer={
          <BoardActionButton
            label="Continue"
            onClick={() => {
              if (activeEvent?.seq != null) {
                setDismissThief(activeEvent.seq);
              }
            }}
          />
        }
      >
        <p className="text-sm font-semibold">
          A thief stole{" "}
          <span className="tabular-nums">
            ${(activeEvent?.amount ?? 0).toLocaleString()}
          </span>{" "}
          from{" "}
          {activeEvent?.playerId
            ? (playerNames.get(activeEvent.playerId) ?? "A player")
            : "A player"}
          .
        </p>
        <p className="mt-1.5 text-xs opacity-70">
          The stolen cash is gone for good.
        </p>
      </BoardOverlayShell>

      <BoardOverlayShell
        open={
          !isAnimating &&
          activeEvent?.type === "tax_bribe" &&
          activeEvent.seq !== dismissTaxBribe &&
          activeEvent.caught === false
        }
        title="Bribe accepted"
        subtitle="The auditor looked the other way."
        tone="emerald"
        footer={
          <BoardActionButton
            label="Continue"
            onClick={() => {
              if (activeEvent?.seq != null) {
                setDismissTaxBribe(activeEvent.seq);
              }
            }}
          />
        }
      >
        <p className="text-sm font-semibold">
          Paid{" "}
          <span className="tabular-nums">
            ${(activeEvent?.amount ?? 0).toLocaleString()}
          </span>{" "}
          instead of the full tax.
        </p>
      </BoardOverlayShell>

      <BoardOverlayShell
        open={showTaxDecision}
        title="Tax due"
        subtitle={taxSpaceName ? String(taxSpaceName) : undefined}
        tone="amber"
        footer={
          showTax ? (
            <>
              <BoardActionButton
                label={`Pay $${taxAmount}`}
                disabled={actionsLocked}
                onClick={() => void dispatchAction({ type: "pay_tax" })}
              />
              <BoardActionButton
                label={`Bribe $${bribeAmount}`}
                variant="secondary"
                disabled={actionsLocked}
                onClick={() =>
                  void dispatchAction({ type: "attempt_tax_bribe" })
                }
              />
            </>
          ) : (
            <p className="w-full text-xs text-amber-900/75">
              Waiting for{" "}
              {taxBribe
                ? (playerNames.get(taxBribe.playerId) ?? "player")
                : "player"}{" "}
              to pay or bribe…
            </p>
          )
        }
      >
        {showTax ? (
          <p className="text-xs text-amber-900/80">
            Pay the full ${taxAmount}, or slip the auditor ${bribeAmount}{" "}
            (half). About 1 in 3 bribes get caught — then you pay the full tax
            and go straight to the Audit Office.
          </p>
        ) : (
          <p className="text-xs text-amber-900/80">
            ${taxAmount} tax due
            {taxBribe ? ` · bribe option $${bribeAmount}` : ""}.
          </p>
        )}
      </BoardOverlayShell>

      <SalaryNegotiationPanel
        state={state}
        sessionUserId={sessionUserId}
        isActionPending={isActionPending}
        isAnimating={isAnimating}
        dispatchAction={dispatchAction}
      />

      <LoanPanel
        open={loanOpen}
        onClose={onCloseLoan}
        state={state}
        sessionUserId={sessionUserId}
        isActionPending={isActionPending}
        isAnimating={isAnimating}
        canAct={canUseLoan}
        dispatchAction={dispatchAction}
      />

      <TradeOfferPanel
        state={state}
        sessionUserId={sessionUserId}
        playerNames={playerNames}
        isActionPending={isActionPending}
        isAnimating={isAnimating}
        dispatchAction={dispatchAction}
      />

      <BoardOverlayShell
        open={showJail}
        title="Under audit"
        subtitle="Pay the fine, use a card, or roll for doubles."
        tone="amber"
        footer={
          <>
            <BoardActionButton
              label="Roll for doubles"
              disabled={actionsLocked}
              onClick={() => void dispatchAction({ type: "roll_dice" })}
              icon={<DiceIcon className="h-4 w-4" />}
            />
            <BoardActionButton
              label="Pay $50"
              disabled={actionsLocked}
              onClick={() => void dispatchAction({ type: "pay_jail_fine" })}
            />
            {jailCards?.wildcard ? (
              <BoardActionButton
                label="Use Wildcard"
                variant="secondary"
                disabled={actionsLocked}
                onClick={() =>
                  void dispatchAction({
                    type: "use_audit_card",
                    deck: "wildcard",
                  })
                }
              />
            ) : null}
            {jailCards?.bailout_fund ? (
              <BoardActionButton
                label="Use Bailout card"
                variant="secondary"
                disabled={actionsLocked}
                onClick={() =>
                  void dispatchAction({
                    type: "use_audit_card",
                    deck: "bailout_fund",
                  })
                }
              />
            ) : null}
          </>
        }
      >
        <p className="text-xs text-amber-900/75">
          Doubles get you out. Three failed attempts and you must pay.
        </p>
      </BoardOverlayShell>

      <BoardOverlayShell
        open={showDebt && !!pendingDebt}
        title="Payment due"
        subtitle={
          pendingDebt?.spaceId
            ? (BOARD_SPACES.find((s) => s.id === pendingDebt.spaceId)?.name ??
              "Property")
            : pendingDebt?.reason === "tax"
              ? state.taxBribe?.caught
                ? "Bribe failed — full tax due"
                : "Tax"
              : pendingDebt?.reason === "jail"
                ? "Audit fine"
                : ""
        }
        tone="amber"
        footer={
          isDebtTurn ? (
            <BoardActionButton
              label={isActionPending ? "…" : debtPayLabel}
              disabled={isActionPending || needsToRaiseCash}
              onClick={() => void dispatchAction({ type: "pay_debt" })}
            />
          ) : (
            <p className="w-full text-xs text-amber-900/75">
              Waiting for{" "}
              {pendingDebt
                ? (playerNames.get(pendingDebt.debtorId) ?? "player")
                : "player"}{" "}
              to pay…
            </p>
          )
        }
      >
        {pendingDebt ? (
          <div className="space-y-2">
            {pendingDebt.spaceId ? (
              <PropertyDetailCard
                spaceId={pendingDebt.spaceId}
                state={state}
                playerNames={playerNames}
                compact
              />
            ) : null}
            <p className="text-xs text-amber-900/80">
              {pendingDebt.debtorId === sessionUserId
                ? "You owe "
                : `${playerNames.get(pendingDebt.debtorId) ?? "player"} owes `}
              ${pendingDebt.amount}
              {pendingDebt.creditorId
                ? ` to ${playerNames.get(pendingDebt.creditorId) ?? "another player"}`
                : " to the bank"}
              .
              {isDebtTurn && myPlayer && myPlayer.cash < pendingDebt.amount
                ? canRaiseCashForDebt(state, sessionUserId)
                  ? " Raise cash from your properties in the sidebar, then pay."
                  : " You cannot raise enough — declare bankruptcy."
                : isDebtTurn
                  ? " You have enough cash to pay."
                  : null}
            </p>
          </div>
        ) : null}
      </BoardOverlayShell>

      <BoardOverlayShell
        open={showBuy && !!pendingSpaceId}
        title="Buy property?"
        subtitle={buySpaceName ? String(buySpaceName) : undefined}
        tone="paper"
        footer={
          <>
            <BoardActionButton
              label="Buy"
              disabled={
                actionsLocked ||
                (myPlayer &&
                  myPlayer.cash <
                    (BOARD_SPACES.find((s) => s.id === pendingSpaceId)?.price ??
                      0))
              }
              onClick={() => void dispatchAction({ type: "buy_property" })}
            />
            <BoardActionButton
              label="Auction"
              variant="secondary"
              disabled={actionsLocked}
              onClick={() => void dispatchAction({ type: "start_auction" })}
            />
            <BoardActionButton
              label="Pass"
              variant="secondary"
              disabled={actionsLocked}
              onClick={() => void dispatchAction({ type: "pass_property" })}
            />
          </>
        }
      >
        {pendingSpaceId ? (
          <PropertyDetailCard
            spaceId={pendingSpaceId}
            state={state}
            playerNames={playerNames}
            compact
          />
        ) : null}
      </BoardOverlayShell>

      <BoardOverlayShell
        open={showAuction && !!auction}
        title="Auction"
        subtitle={
          auction
            ? `${BOARD_SPACES.find((s) => s.id === auction.spaceId)?.name ?? "Property"} · high bid $${auction.highBid}${
                auction.highBidderId
                  ? ` · ${playerNames.get(auction.highBidderId) ?? "player"}`
                  : ""
              }`
            : undefined
        }
        tone="amber"
        footer={
          isAuctionTurn && auction ? (
            <>
              <label className="flex w-full items-center gap-2 text-xs text-amber-50">
                Bid $
                <input
                  type="number"
                  min={auction.highBid + 1}
                  value={bidAmount}
                  onChange={(event) => setBidAmount(Number(event.target.value))}
                  className="w-24 rounded border border-amber-200/30 bg-amber-900/50 px-2 py-1 text-amber-50"
                />
              </label>
              <BoardActionButton
                label="Place bid"
                disabled={
                  actionsLocked || (myPlayer && myPlayer.cash < bidAmount)
                }
                onClick={() =>
                  void dispatchAction({
                    type: "auction_bid",
                    amount: bidAmount,
                  })
                }
              />
              <BoardActionButton
                label="Pass"
                variant="secondary"
                disabled={actionsLocked}
                onClick={() => void dispatchAction({ type: "auction_pass" })}
              />
            </>
          ) : (
            <p className="w-full text-xs text-amber-900/75">
              Waiting for{" "}
              {auction
                ? (playerNames.get(auction.activeBidderId) ?? "bidder")
                : "bidder"}
              …
            </p>
          )
        }
      >
        {auction ? (
          <PropertyDetailCard
            spaceId={auction.spaceId}
            state={state}
            playerNames={playerNames}
            compact
          />
        ) : null}
      </BoardOverlayShell>

      <BoardOverlayShell
        open={cardVisible}
        title={
          state.pendingCard?.deck === "wildcard" ? "Wildcard" : "Bailout Fund"
        }
        tone="paper"
        hideHeader
        className={
          state.pendingCard?.deck === "wildcard"
            ? "overflow-hidden border-[#F97316] p-0! shadow-[4px_4px_0_rgba(249,115,22,0.35)]"
            : "overflow-hidden border-[#EC4899] p-0! shadow-[4px_4px_0_rgba(236,72,153,0.35)]"
        }
        footer={
          isCardTurn ? (
            <div className="w-full px-3 pb-3">
              <BoardActionButton
                label={"Continue"}
                disabled={actionsLocked}
                onClick={() =>
                  void dispatchAction({ type: "acknowledge_card" })
                }
              />
            </div>
          ) : (
            <p className="text-ink/60 w-full px-3 pb-3 text-xs">
              Waiting for{" "}
              {state.pendingCard
                ? (playerNames.get(state.pendingCard.playerId ?? "") ??
                  "player")
                : "player"}{" "}
              to continue…
            </p>
          )
        }
      >
        <div
          className="font-display px-3 py-2.5 text-center text-sm font-black tracking-[0.12em] text-white uppercase"
          style={{
            backgroundColor:
              state.pendingCard?.deck === "wildcard" ? "#F97316" : "#EC4899",
            backgroundImage:
              "linear-gradient(135deg, rgba(255,255,255,0.22) 0%, transparent 55%)",
          }}
        >
          {state.pendingCard?.deck === "wildcard" ? "Wildcard" : "Bailout Fund"}
        </div>
        {state.pendingCard ? (
          <p className="text-ink/55 px-3 pt-2 text-center text-[0.65rem]">
            {playerNames.get(state.pendingCard.playerId ?? "") ?? "Player"} drew
            this card
          </p>
        ) : null}
        <p className="text-ink px-4 py-3 text-left text-sm leading-relaxed">
          {state.pendingCard?.text}
        </p>
      </BoardOverlayShell>
    </>
  );
}
