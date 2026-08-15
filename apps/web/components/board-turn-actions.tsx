"use client";

import { canManageAssets, canRaiseCashForDebt } from "@repo/engine/debt";
import { BOARD_SPACES, taxBribeAmount } from "@repo/shared";
import type { GameAction, GameEvent, GameState } from "@repo/types";
import { canResolvePendingCard } from "@/lib/turn-event";
import Image from "next/image";
import { useEffect, useState } from "react";
import { DiceIcon } from "./game-board/board-icons";
import {
  BoardActionButton,
  BoardOverlayShell,
  GameActionHost,
  type OverlayEntry,
} from "./game-board/board-overlay-shell";
import { useLoanOverlay } from "./loan-panel";
import {
  PropertyDetailCard,
  type PropertyFinanceActions,
} from "./property-detail-card";
import { useSalaryNegotiationOverlay } from "./salary-negotiation-panel";
import { useTradeOfferOverlay } from "./trade-offer-panel";

function OverlayAccentIcon({
  src,
  chipClassName,
}: {
  src: string;
  chipClassName: string;
}) {
  return (
    <div
      className={`pointer-events-none hidden shrink-0 rounded-2xl p-2 sm:block ${chipClassName}`}
    >
      <Image
        src={src}
        alt=""
        aria-hidden
        width={92}
        height={92}
        className="h-20 w-20 opacity-75"
      />
    </div>
  );
}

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
  selectedSpaceId: string | null;
  onClearSelectedSpace: () => void;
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
  selectedSpaceId,
  onClearSelectedSpace,
  dispatchAction,
}: BoardTurnActionsProps) {
  const auction = state.auction;
  const auctionBidKey = auction
    ? `${auction.spaceId}:${auction.highBid}`
    : null;
  const [bidDraft, setBidDraft] = useState<{
    key: string;
    amount: number;
  } | null>(null);
  const bidAmount =
    auction && bidDraft?.key === auctionBidKey
      ? bidDraft.amount
      : (auction?.highBid ?? 0) + 1;
  const setBidAmount = (amount: number) => {
    if (!auctionBidKey) {
      return;
    }
    setBidDraft({ key: auctionBidKey, amount });
  };
  const [dismissThief, setDismissThief] = useState<number | null>(null);
  const myPlayer = state.players.find((p) => p.playerId === sessionUserId);
  const inJail = sessionUserId in state.jail;
  const holdsWildcardRelease =
    state.auditReleaseHolder.wildcard === sessionUserId;
  const holdsBailoutRelease =
    state.auditReleaseHolder.bailout_fund === sessionUserId;
  const actionsLocked = isActionPending || isAnimating;
  const landed = !isAnimating;

  const salaryEntry = useSalaryNegotiationOverlay({
    state,
    sessionUserId,
    isActionPending,
    isAnimating,
    dispatchAction,
  });

  const loanEntry = useLoanOverlay({
    open: loanOpen && canUseLoan,
    onClose: onCloseLoan,
    state,
    sessionUserId,
    isActionPending,
    isAnimating,
    canAct: canUseLoan,
    dispatchAction,
  });

  const tradeEntry = useTradeOfferOverlay({
    state,
    sessionUserId,
    playerNames,
    isActionPending,
    isAnimating,
    dispatchAction,
  });

  const pendingDebt = state.pendingDebtQueue[0];
  const showDebt = landed && state.phase === "debt_decision" && !!pendingDebt;
  const isDebtTurn = showDebt && pendingDebt.debtorId === sessionUserId;
  const debtAmount = pendingDebt?.amount ?? 0;
  const needsToRaiseCash =
    isDebtTurn &&
    !!myPlayer &&
    myPlayer.cash < debtAmount &&
    canRaiseCashForDebt(state, sessionUserId);
  const canRaise = isDebtTurn && canRaiseCashForDebt(state, sessionUserId);
  const debtPayLabel =
    isDebtTurn && myPlayer && myPlayer.cash < debtAmount && !canRaise
      ? "Declare bankruptcy"
      : `Pay $${debtAmount}`;

  const showJail =
    landed &&
    inJail &&
    isMyTurn &&
    (state.phase === "jail_decision" || state.phase === "roll") &&
    !!myPlayer &&
    !myPlayer.bankrupt;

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

  const isAuctionTurn =
    state.phase === "auction" && auction?.activeBidderId === sessionUserId;
  const showAuction = landed && state.phase === "auction" && !!auction;

  const isCardTurn = canResolvePendingCard(state, sessionUserId);
  const cardVisible =
    landed && state.phase === "card_decision" && !!state.pendingCard;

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

  useEffect(() => {
    if (!selectedSpaceId) {
      return;
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClearSelectedSpace();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedSpaceId, onClearSelectedSpace]);

  useEffect(() => {
    if (
      isAnimating ||
      activeEvent?.type !== "vault_robbery" ||
      !activeEvent.playerId ||
      activeEvent.playerId === sessionUserId ||
      activeEvent.seq === dismissThief
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      setDismissThief(activeEvent.seq);
    }, 1800);

    return () => window.clearTimeout(timer);
  }, [activeEvent, dismissThief, isAnimating, sessionUserId]);

  const buySpaceName =
    pendingSpaceId &&
    (BOARD_SPACES.find((s) => s.id === pendingSpaceId)?.name ?? "Property");

  const financeActions: PropertyFinanceActions = {
    sessionUserId,
    canManage: canManageAssets(state, sessionUserId),
    blockUnmortgage:
      state.phase === "debt_decision" &&
      pendingDebt?.debtorId === sessionUserId,
    isActionPending:
      isActionPending || (isAnimating && state.phase !== "debt_decision"),
    dispatchAction: async (action) => {
      if (
        action.type === "mortgage_property" &&
        state.phase === "debt_decision"
      ) {
        onClearSelectedSpace();
      }
      await dispatchAction(action);
    },
  };

  const inspectSpace = selectedSpaceId
    ? BOARD_SPACES.find((s) => s.id === selectedSpaceId)
    : null;

  const raiseHint = (() => {
    if (!isDebtTurn || !myPlayer || !pendingDebt) {
      return null;
    }
    if (myPlayer.cash >= pendingDebt.amount) {
      return "You have enough cash to pay.";
    }
    if (!canRaise) {
      return "You cannot raise enough — declare bankruptcy.";
    }
    return "Tap your properties on the board to mortgage. Sell buildings first if a set still has buildings.";
  })();

  const debtSubtitle = pendingDebt?.spaceId
    ? (BOARD_SPACES.find((s) => s.id === pendingDebt.spaceId)?.name ??
      "Property")
    : pendingDebt?.reason === "tax"
      ? state.taxBribe?.caught
        ? "Bribe failed — full tax due"
        : "Tax"
      : pendingDebt?.reason === "jail"
        ? "Audit fine"
        : "";

  function buildInspectEntry(stack?: "debt" | "trade"): OverlayEntry {
    return {
      key: stack ? `inspect-${stack}` : "inspect",
      tone: "paper",
      interaction: "passThrough",
      footer: (
        <BoardActionButton
          label="Close"
          variant="secondary"
          onClick={onClearSelectedSpace}
        />
      ),
      body: selectedSpaceId ? (
        <PropertyDetailCard
          spaceId={selectedSpaceId}
          state={state}
          playerNames={playerNames}
          financeActions={financeActions}
        />
      ) : null,
    };
  }

  const entry: OverlayEntry | null = (() => {
    if (
      !isAnimating &&
      activeEvent?.type === "vault_robbery" &&
      !!activeEvent.playerId &&
      activeEvent.seq !== dismissThief
    ) {
      return {
        key: "vault_robbery",
        title: "The Vault",
        tone: "amber",
        interaction: "blocking",
        className: "min-h-[12rem] justify-between overflow-hidden",
        footer:
          activeEvent?.playerId && activeEvent.playerId === sessionUserId ? (
            <>
              <BoardActionButton
                label="Continue"
                onClick={() => {
                  if (activeEvent?.seq != null) {
                    setDismissThief(activeEvent.seq);
                  }
                }}
              />
            </>
          ) : null,
        body: (
          <div className="flex min-h-24 items-center gap-4">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">
                A thief stole{" "}
                <span className="tabular-nums">
                  ${(activeEvent?.amount ?? 0).toLocaleString()}
                </span>{" "}
                from{" "}
                {activeEvent?.playerId && activeEvent.playerId === sessionUserId
                  ? "you"
                  : playerNames.get(activeEvent.playerId)}
                .
                <span className="mt-1.5 block text-xs font-normal opacity-70">
                  The stolen cash is gone for good.
                </span>
              </p>
            </div>
            <OverlayAccentIcon
              src="/images/robber.svg"
              chipClassName="bg-amber-900/6"
            />
          </div>
        ),
      };
    }

    if (
      !isAnimating &&
      activeEvent?.type === "tax_bribe" &&
      activeEvent.caught === false
    ) {
      return {
        key: "bribe_accepted",
        title: "Bribe accepted",
        subtitle: "The auditor looked the other way.",
        tone: "emerald",
        interaction: "blocking",
        className: "min-h-[11rem] justify-between overflow-hidden",
        body: (
          <div className="flex min-h-20 items-center gap-4">
            <p className="min-w-0 flex-1 text-sm font-semibold">
              Paid{" "}
              <span className="tabular-nums">
                ${(activeEvent?.amount ?? 0).toLocaleString()}
              </span>{" "}
              instead of the full tax.
            </p>
            <OverlayAccentIcon
              src="/images/tax-bribe.svg"
              chipClassName="bg-emerald-900/8"
            />
          </div>
        ),
      };
    }

    if (showTaxDecision) {
      return {
        key: "tax",
        title: "Tax due",
        subtitle: taxSpaceName ? String(taxSpaceName) : undefined,
        tone: "amber",
        interaction: "blocking",
        className: "min-h-[11rem] justify-between overflow-hidden",
        footer: showTax ? (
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
              onClick={() => void dispatchAction({ type: "attempt_tax_bribe" })}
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
        ),
        body: (
          <div className="flex min-h-16 items-center gap-4">
            <div className="min-w-0 flex-1">
              {showTax ? (
                <p className="text-xs text-amber-900/80">
                  Pay the full ${taxAmount}, or slip the auditor ${bribeAmount}{" "}
                  (half). About 1 in 3 bribes get caught — then you pay the full
                  tax and go straight to the Audit Office.
                </p>
              ) : (
                <p className="text-xs text-amber-900/80">
                  ${taxAmount} tax due
                  {taxBribe ? ` · bribe option $${bribeAmount}` : ""}.
                </p>
              )}
            </div>
            <OverlayAccentIcon
              src="/images/tax-decision.svg"
              chipClassName="bg-amber-900/6"
            />
          </div>
        ),
      };
    }

    if (showJail) {
      return {
        key: "jail",
        title: "Under audit",
        subtitle: "Pay the fine, use a card, or roll for doubles.",
        tone: "amber",
        interaction: "blocking",
        className: "min-h-[11rem] justify-between overflow-hidden",
        footer: (
          <>
            <BoardActionButton
              label="Roll for doubles"
              disabled={actionsLocked || state.jail[sessionUserId]?.turns >= 3}
              onClick={() => void dispatchAction({ type: "roll_dice" })}
              icon={<DiceIcon className="h-4 w-4" />}
            />
            <BoardActionButton
              label="Pay $50"
              disabled={actionsLocked}
              onClick={() => void dispatchAction({ type: "pay_jail_fine" })}
            />
            {holdsWildcardRelease ? (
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
            {holdsBailoutRelease ? (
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
        ),
        body: (
          <div className="flex min-h-16 items-center gap-4">
            <p className="min-w-0 flex-1 text-xs text-amber-900/75">
              Doubles get you out. Three failed attempts and you must pay.
            </p>
            <OverlayAccentIcon
              src="/images/gavel.svg"
              chipClassName="bg-amber-900/6"
            />
          </div>
        ),
      };
    }

    if (showBuy && pendingSpaceId) {
      return {
        key: "buy",
        title: "Buy property?",
        subtitle: buySpaceName ? String(buySpaceName) : undefined,
        tone: "paper",
        interaction: "blocking",
        footer: (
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
        ),
        body: (
          <PropertyDetailCard
            spaceId={pendingSpaceId}
            state={state}
            playerNames={playerNames}
            compact
          />
        ),
      };
    }

    if (showAuction && auction) {
      return {
        key: "auction",
        title: "Auction",
        subtitle: `${BOARD_SPACES.find((s) => s.id === auction.spaceId)?.name ?? "Property"} · high bid $${auction.highBid}${
          auction.highBidderId
            ? ` · ${playerNames.get(auction.highBidderId) ?? "player"}`
            : ""
        }`,
        tone: "amber",
        interaction: "blocking",
        footer: isAuctionTurn ? (
          <>
            <label className="flex w-full items-center gap-2 text-xs">
              Bid $
              <input
                type="number"
                min={auction.highBid + 1}
                value={bidAmount}
                onChange={(event) => setBidAmount(Number(event.target.value))}
                className="border-ink/20 w-24 rounded border bg-white px-2 py-1"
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
            Waiting for {playerNames.get(auction.activeBidderId) ?? "bidder"}…
          </p>
        ),
        body: (
          <PropertyDetailCard
            spaceId={auction.spaceId}
            state={state}
            playerNames={playerNames}
            compact
          />
        ),
      };
    }

    if (cardVisible) {
      return {
        key: "card",
        tone: "paper",
        interaction: "blocking",
        className:
          state.pendingCard?.deck === "wildcard"
            ? "overflow-hidden border-[#F97316] p-0! shadow-[4px_4px_0_rgba(249,115,22,0.35)]"
            : "overflow-hidden border-[#EC4899] p-0! shadow-[4px_4px_0_rgba(236,72,153,0.35)]",
        footer: isCardTurn ? (
          <div className="mx-auto self-center px-3 pb-3">
            <BoardActionButton
              label="Continue"
              disabled={actionsLocked}
              onClick={() => void dispatchAction({ type: "acknowledge_card" })}
            />
          </div>
        ) : (
          <p className="text-ink/60 w-full px-3 pb-3 text-xs">
            Waiting for{" "}
            {state.pendingCard
              ? (playerNames.get(state.pendingCard.playerId ?? "") ?? "player")
              : "player"}{" "}
            to continue…
          </p>
        ),
        body: (
          <>
            <div
              className="font-display px-3 py-2.5 text-center text-sm font-black tracking-[0.12em] text-white uppercase"
              style={{
                backgroundColor:
                  state.pendingCard?.deck === "wildcard"
                    ? "#F97316"
                    : "#EC4899",
                backgroundImage:
                  "linear-gradient(135deg, rgba(255,255,255,0.22) 0%, transparent 55%)",
              }}
            >
              {state.pendingCard?.deck === "wildcard"
                ? "Wildcard"
                : "Bailout Fund"}
            </div>
            <div className="flex items-center gap-3 px-4 py-3">
              <p className="text-ink min-w-0 flex-1 text-left text-sm leading-relaxed">
                {state.pendingCard?.text}
              </p>
              <OverlayAccentIcon
                src={
                  state.pendingCard?.deck === "wildcard"
                    ? "/images/wildcard.svg"
                    : "/images/bailout_fund.svg"
                }
                chipClassName={
                  state.pendingCard?.deck === "wildcard"
                    ? "bg-orange-500/10"
                    : "bg-pink-500/10"
                }
              />
            </div>
          </>
        ),
      };
    }

    if (salaryEntry) {
      return salaryEntry;
    }

    if (tradeEntry && selectedSpaceId && inspectSpace) {
      return buildInspectEntry("trade");
    }

    if (tradeEntry) {
      return tradeEntry;
    }

    if (showDebt && pendingDebt && selectedSpaceId && inspectSpace) {
      return buildInspectEntry("debt");
    }

    if (showDebt && pendingDebt) {
      return {
        key: "debt",
        title: "Payment due",
        subtitle: debtSubtitle,
        tone: "amber",
        interaction: "passThrough",
        footer: isDebtTurn ? (
          <BoardActionButton
            label={debtPayLabel}
            disabled={isActionPending || needsToRaiseCash}
            onClick={() => void dispatchAction({ type: "pay_debt" })}
          />
        ) : (
          <p className="w-full text-xs text-amber-900/75">
            Waiting for {playerNames.get(pendingDebt.debtorId) ?? "player"} to
            pay…
          </p>
        ),
        body: (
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
              .{raiseHint ? ` ${raiseHint}` : null}
            </p>
          </div>
        ),
      };
    }

    if (loanEntry) {
      return loanEntry;
    }

    if (selectedSpaceId && inspectSpace) {
      return buildInspectEntry();
    }

    return null;
  })();

  return <GameActionHost entry={entry} />;
}
