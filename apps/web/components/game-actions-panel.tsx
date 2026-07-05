"use client";

import {
  WILDCARD_CARDS,
  BAILOUT_FUND_CARDS,
  BOARD_SPACES,
} from "@repo/shared";
import type { GameAction, GameState, AuditCardInventory } from "@repo/types";
import { EMPTY_AUDIT_CARD_COUNTS } from "@repo/types";
import { canRaiseCashForDebt } from "@repo/engine/debt";
import { canResolvePendingCard, describeTurnEvent } from "@/lib/turn-event";
import { useEffect, useRef, useState } from "react";
import { DiceIcon } from "./game-board/board-icons";
import { PropertyManagementPanel } from "./property-management";

interface GameActionsPanelProps {
  state: GameState;
  sessionUserId: string;
  playerNames: Map<string, string>;
  isMyTurn: boolean;
  isActionPending: boolean;
  dispatchAction: (action: GameAction) => Promise<void>;
}

type CardDeck = "wildcard" | "bailout_fund";

const DECK_LABELS: Record<CardDeck, string> = {
  wildcard: "Wildcard",
  bailout_fund: "Bailout Fund",
};

const DECK_DEFINITIONS: Record<
  CardDeck,
  typeof WILDCARD_CARDS | typeof BAILOUT_FUND_CARDS
> = {
  wildcard: WILDCARD_CARDS,
  bailout_fund: BAILOUT_FUND_CARDS,
};

const phaseLabels: Record<GameState["phase"], string> = {
  roll: "Roll the dice to move",
  jail_decision: "In jail — pay, use a card, or roll for doubles",
  buy_decision: "Buy, auction, or pass on this property",
  auction: "Place a bid or pass",
  card_decision: "Resolve your card",
  debt_decision: "Raise cash to pay what you owe",
  go_race_betting: "GO Grand Prix — place your bet on the board overlay",
  go_race: "GO Grand Prix — watch the race on the board overlay",
  turn_end: "Manage properties or end your turn",
  finished: "Game over",
};

export function GameActionsPanel({
  state,
  sessionUserId,
  playerNames,
  isMyTurn,
  isActionPending,
  dispatchAction,
}: GameActionsPanelProps) {
  const [tradeOpen, setTradeOpen] = useState(false);
  const [tradeTarget, setTradeTarget] = useState("");
  const [offerCash, setOfferCash] = useState(0);
  const [requestCash, setRequestCash] = useState(0);
  const [offerProperties, setOfferProperties] = useState<string[]>([]);
  const [requestProperties, setRequestProperties] = useState<string[]>([]);
  const [offerJailCardKeys, setOfferJailCardKeys] = useState<string[]>([]);
  const [requestJailCardKeys, setRequestJailCardKeys] = useState<string[]>([]);
  const [bidAmount, setBidAmount] = useState(1);
  const prevPendingTrade = useRef(state.pendingTrade);

  function resetTradeForm() {
    setOfferProperties([]);
    setRequestProperties([]);
    setOfferCash(0);
    setRequestCash(0);
    setOfferJailCardKeys([]);
    setRequestJailCardKeys([]);
  }

  useEffect(() => {
    setOfferProperties((prev) =>
      prev.filter((id) => state.ownership[id] === sessionUserId),
    );
    setRequestProperties((prev) =>
      tradeTarget
        ? prev.filter((id) => state.ownership[id] === tradeTarget)
        : [],
    );
  }, [state.ownership, sessionUserId, tradeTarget]);

  useEffect(() => {
    if (prevPendingTrade.current && !state.pendingTrade) {
      resetTradeForm();
    }
    prevPendingTrade.current = state.pendingTrade;
  }, [state.pendingTrade]);

  const myPlayer = state.players.find((p) => p.playerId === sessionUserId);
  const inJail = sessionUserId in state.jail;
  const showJailActions =
    inJail &&
    isMyTurn &&
    (state.phase === "jail_decision" || state.phase === "roll");
  const pendingTrade = state.pendingTrade;
  const pendingDebt = state.pendingDebtQueue[0];
  const isAuctionTurn =
    state.phase === "auction" &&
    state.auction?.activeBidderId === sessionUserId;
  const isDebtTurn =
    state.phase === "debt_decision" && pendingDebt?.debtorId === sessionUserId;
  const isCardTurn = canResolvePendingCard(state, sessionUserId);
  const canAct =
    isCardTurn ||
    (isMyTurn && state.phase !== "card_decision") ||
    isAuctionTurn ||
    isDebtTurn;
  const myProperties = Object.entries(state.ownership)
    .filter(([, ownerId]) => ownerId === sessionUserId)
    .map(([spaceId]) => spaceId)
    .filter((spaceId) => (state.buildings[spaceId] ?? 0) === 0);

  const jailCards = state.auditCards[sessionUserId];

  function mortgageAssumeCost(propertyIds: string[]) {
    return propertyIds.reduce((total, spaceId) => {
      if (!state.mortgaged[spaceId]) {
        return total;
      }

      const space = BOARD_SPACES.find((entry) => entry.id === spaceId);
      if (!space?.price) {
        return total;
      }

      return total + Math.ceil(Math.floor(space.price / 2) * 0.1);
    }, 0);
  }

  const myInventory = state.auditCardInventory[sessionUserId];
  const targetInventory = tradeTarget
    ? state.auditCardInventory[tradeTarget]
    : undefined;
  const myJailCardCounts =
    state.auditCards[sessionUserId] ?? { ...EMPTY_AUDIT_CARD_COUNTS };
  const targetJailCardCounts = tradeTarget
    ? (state.auditCards[tradeTarget] ?? { ...EMPTY_AUDIT_CARD_COUNTS })
    : { ...EMPTY_AUDIT_CARD_COUNTS };
  const myTradableInventory = jailCardInventoryForTrade(
    myInventory,
    myJailCardCounts,
  );
  const targetTradableInventory = tradeTarget
    ? jailCardInventoryForTrade(targetInventory, targetJailCardCounts)
    : undefined;
  const validOfferJailCardKeys = sanitizeJailCardKeys(
    offerJailCardKeys,
    myTradableInventory,
    "offer",
  );
  const validRequestJailCardKeys = sanitizeJailCardKeys(
    requestJailCardKeys,
    targetTradableInventory,
    "request",
  );
  const myHasJailCards =
    myJailCardCounts.wildcard > 0 || myJailCardCounts.bailout_fund > 0;
  const targetHasJailCards =
    targetJailCardCounts.wildcard > 0 || targetJailCardCounts.bailout_fund > 0;

  function toggleProperty(
    spaceId: string,
    selected: string[],
    setSelected: (value: string[]) => void,
  ) {
    setSelected(
      selected.includes(spaceId)
        ? selected.filter((id) => id !== spaceId)
        : [...selected, spaceId],
    );
  }

  const targetProperties = tradeTarget
    ? Object.entries(state.ownership)
        .filter(
          ([spaceId, ownerId]) =>
            ownerId === tradeTarget &&
            (state.buildings[spaceId] ?? 0) === 0,
        )
        .map(([spaceId]) => spaceId)
    : [];

  if (pendingTrade) {
    const isRecipient = pendingTrade.toPlayerId === sessionUserId;
    const isProposer = pendingTrade.fromPlayerId === sessionUserId;
    const fromName = playerNames.get(pendingTrade.fromPlayerId) ?? "Player";
    const toName = playerNames.get(pendingTrade.toPlayerId) ?? "Player";
    const partnerName = isRecipient ? fromName : isProposer ? toName : null;

    const myGive = isRecipient
      ? {
          cash: pendingTrade.toCash,
          properties: pendingTrade.toProperties,
          cards: pendingTrade.toAuditCards,
        }
      : {
          cash: pendingTrade.fromCash,
          properties: pendingTrade.fromProperties,
          cards: pendingTrade.fromAuditCards,
        };

    const myReceive = isRecipient
      ? {
          cash: pendingTrade.fromCash,
          properties: pendingTrade.fromProperties,
          cards: pendingTrade.fromAuditCards,
        }
      : {
          cash: pendingTrade.toCash,
          properties: pendingTrade.toProperties,
          cards: pendingTrade.toAuditCards,
        };

    const mortgageCost = isRecipient
      ? mortgageAssumeCost(pendingTrade.fromProperties)
      : isProposer
        ? mortgageAssumeCost(pendingTrade.toProperties)
        : 0;

    return (
      <div className="rounded-2xl border border-amber-400/30 bg-emerald-950/50 p-5">
        <h2 className="text-lg font-semibold text-white">Trade offer</h2>
        <p className="mt-2 text-sm text-emerald-100/80">
          {isRecipient
            ? `${fromName} sent you a trade offer.`
            : isProposer
              ? `Waiting for ${toName} to respond.`
              : `${fromName} proposed a trade with ${toName}.`}
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
          <TradeSidePanel
            title={
              isRecipient || isProposer
                ? "You give"
                : `${fromName} gives`
            }
            cash={myGive.cash}
            properties={myGive.properties}
            cards={myGive.cards}
            mortgaged={state.mortgaged}
            variant="give"
          />
          <TradeSidePanel
            title={
              isRecipient || isProposer
                ? "You receive"
                : `${fromName} receives`
            }
            cash={myReceive.cash}
            properties={myReceive.properties}
            cards={myReceive.cards}
            mortgaged={state.mortgaged}
            variant="receive"
          />
        </div>

        {mortgageCost > 0 && (isRecipient || isProposer) ? (
          <p className="mt-3 text-xs text-amber-200/80">
            You pay ${mortgageCost} to assume mortgaged properties you receive.
          </p>
        ) : null}

        {isRecipient && partnerName ? (
          <p className="mt-2 text-xs text-emerald-200/50">
            Properties and cards listed under &ldquo;You give&rdquo; come from
            your holdings; &ldquo;You receive&rdquo; is what {partnerName} puts
            in.
          </p>
        ) : null}

        <div className="mt-4 flex flex-wrap gap-2">
          {isRecipient ? (
            <>
              <ActionButton
                label="Accept"
                disabled={isActionPending}
                onClick={() => dispatchAction({ type: "accept_trade" })}
              />
              <ActionButton
                label="Reject"
                variant="secondary"
                disabled={isActionPending}
                onClick={() => dispatchAction({ type: "reject_trade" })}
              />
            </>
          ) : null}
          {isProposer ? (
            <ActionButton
              label="Cancel offer"
              variant="secondary"
              disabled={isActionPending}
              onClick={() => dispatchAction({ type: "cancel_trade" })}
            />
          ) : null}
        </div>
      </div>
    );
  }

  if (!myPlayer || myPlayer.bankrupt) {
    if (state.phase === "go_race_betting" || state.phase === "go_race") {
      return (
        <p className="rounded-2xl border border-emerald-400/10 bg-emerald-950/30 px-4 py-3 text-sm text-emerald-200/70">
          GO Grand Prix in progress — use the board overlay to follow the race.
        </p>
      );
    }

    return (
      <p className="rounded-2xl border border-emerald-400/10 bg-emerald-950/30 px-4 py-3 text-sm text-emerald-200/70">
        You are bankrupt.
      </p>
    );
  }

  if (state.phase === "go_race_betting" || state.phase === "go_race") {
    return (
      <div className="rounded-2xl border border-amber-400/30 bg-emerald-950/50 p-5">
        <h2 className="text-lg font-semibold text-white">GO Grand Prix</h2>
        <p className="mt-2 text-sm text-emerald-100/80">
          {phaseLabels[state.phase]}
        </p>
        <p className="mt-2 text-xs text-emerald-200/60">
          Bet, pass, and watch the race using the overlay on the board.
        </p>
      </div>
    );
  }

  if (!canAct && !pendingTrade) {
    const event = describeTurnEvent(state, playerNames, sessionUserId);

    return (
      <p className="rounded-2xl border border-emerald-400/10 bg-emerald-950/30 px-4 py-3 text-sm text-emerald-200/70">
        {event.headline}
        {event.detail ? (
          <>
            <br />
            <span className="text-emerald-200/50">{event.detail}</span>
          </>
        ) : null}
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-emerald-400/20 bg-emerald-950/50 p-5">
        <h2 className="text-lg font-semibold text-white">
          {isDebtTurn && !isMyTurn
            ? "Resolve your debt"
            : isCardTurn
              ? "Resolve your card"
              : "Your turn"}
        </h2>
        <p className="mt-1 text-sm text-emerald-200/70">
          {isCardTurn ? phaseLabels.card_decision : phaseLabels[state.phase]}
        </p>

        {state.pendingCard && isCardTurn ? (
          <div className="mt-4 rounded-lg border border-sky-400/30 bg-sky-950/30 p-3">
            <p className="text-xs font-semibold tracking-wider text-sky-200/80 uppercase">
              {state.pendingCard.deck === "wildcard"
                ? "Wildcard"
                : "Bailout Fund"}
            </p>
            <p className="mt-2 text-sm text-emerald-50">
              {state.pendingCard.text}
            </p>
          </div>
        ) : null}

        <div className="mt-4 flex flex-wrap gap-2">
          {state.phase === "roll" && !inJail ? (
            <ActionButton
              label={isActionPending ? "Rolling..." : "Roll dice"}
              disabled={isActionPending}
              onClick={() => dispatchAction({ type: "roll_dice" })}
              icon={<DiceIcon className="h-4 w-4" />}
            />
          ) : null}

          {showJailActions ? (
            <>
              <ActionButton
                label="Roll for doubles"
                disabled={isActionPending}
                onClick={() => dispatchAction({ type: "roll_dice" })}
                icon={<DiceIcon className="h-4 w-4" />}
              />
              <ActionButton
                label="Pay $50 fine"
                disabled={isActionPending}
                onClick={() => dispatchAction({ type: "pay_jail_fine" })}
              />
              {jailCards?.wildcard ? (
                <ActionButton
                  label="Use Wildcard"
                  variant="secondary"
                  disabled={isActionPending}
                  onClick={() =>
                    dispatchAction({ type: "use_audit_card", deck: "wildcard" })
                  }
                />
              ) : null}
              {jailCards?.bailout_fund ? (
                <ActionButton
                  label="Use Bailout Fund card"
                  variant="secondary"
                  disabled={isActionPending}
                  onClick={() =>
                    dispatchAction({ type: "use_audit_card", deck: "bailout_fund" })
                  }
                />
              ) : null}
            </>
          ) : null}

          {state.phase === "buy_decision" ? (
            <>
              <ActionButton
                label="Buy property"
                disabled={isActionPending}
                onClick={() => dispatchAction({ type: "buy_property" })}
              />
              <ActionButton
                label="Start auction"
                disabled={isActionPending}
                onClick={() => dispatchAction({ type: "start_auction" })}
                variant="secondary"
              />
              <ActionButton
                label="Pass"
                disabled={isActionPending}
                onClick={() => dispatchAction({ type: "pass_property" })}
                variant="secondary"
              />
            </>
          ) : null}

          {state.phase === "auction" && state.auction ? (
            <>
              <p className="w-full text-sm text-emerald-100/80">
                Bidding on{" "}
                {BOARD_SPACES.find((s) => s.id === state.auction?.spaceId)
                  ?.name ?? "property"}
                . High bid: ${state.auction.highBid}
                {state.auction.highBidderId
                  ? ` by ${playerNames.get(state.auction.highBidderId) ?? "player"}`
                  : ""}
              </p>
              {isAuctionTurn ? (
                <>
                  <label className="flex items-center gap-2 text-sm text-emerald-100">
                    Bid $
                    <input
                      type="number"
                      min={state.auction.highBid + 1}
                      value={bidAmount}
                      onChange={(event) =>
                        setBidAmount(Number(event.target.value))
                      }
                      className="w-24 rounded border border-emerald-400/20 bg-emerald-900/40 px-2 py-1"
                    />
                  </label>
                  <ActionButton
                    label="Place bid"
                    disabled={isActionPending}
                    onClick={() =>
                      dispatchAction({
                        type: "auction_bid",
                        amount: bidAmount,
                      })
                    }
                  />
                  <ActionButton
                    label="Pass"
                    variant="secondary"
                    disabled={isActionPending}
                    onClick={() => dispatchAction({ type: "auction_pass" })}
                  />
                </>
              ) : (
                <p className="text-sm text-emerald-200/70">
                  Waiting for{" "}
                  {playerNames.get(state.auction.activeBidderId) ?? "bidder"}
                  ...
                </p>
              )}
            </>
          ) : null}

          {state.phase === "debt_decision" && pendingDebt ? (
            <>
              <p className="w-full text-sm text-emerald-100/80">
                You owe ${pendingDebt.amount}
                {pendingDebt.creditorId
                  ? ` to ${playerNames.get(pendingDebt.creditorId) ?? "another player"}`
                  : " to the bank"}
                {pendingDebt.spaceId
                  ? ` for ${BOARD_SPACES.find((s) => s.id === pendingDebt.spaceId)?.name ?? "property"}`
                  : ""}
                .
                {(myPlayer?.cash ?? 0) < pendingDebt.amount
                  ? canRaiseCashForDebt(state, sessionUserId)
                    ? " Sell or mortgage assets, then pay."
                    : " You cannot raise enough cash — declare bankruptcy."
                  : " You have enough cash to pay."}
              </p>
              <ActionButton
                label={
                  (myPlayer?.cash ?? 0) < pendingDebt.amount &&
                  !canRaiseCashForDebt(state, sessionUserId)
                    ? "Declare bankruptcy"
                    : `Pay $${pendingDebt.amount}`
                }
                disabled={isActionPending}
                onClick={() => dispatchAction({ type: "pay_debt" })}
              />
            </>
          ) : null}

          {isCardTurn ? (
            <ActionButton
              label="Continue"
              disabled={isActionPending}
              onClick={() => dispatchAction({ type: "acknowledge_card" })}
            />
          ) : null}

          {state.phase === "turn_end" ? (
            <ActionButton
              label="End turn"
              disabled={isActionPending}
              onClick={() => dispatchAction({ type: "end_turn" })}
            />
          ) : null}
        </div>
      </div>

      {(state.phase === "turn_end" ||
        state.phase === "roll" ||
        state.phase === "debt_decision") &&
      (isMyTurn || isDebtTurn) ? (
        <PropertyManagementPanel
          state={state}
          sessionUserId={sessionUserId}
          isActionPending={isActionPending}
          allowBuilding={state.phase !== "debt_decision"}
          dispatchAction={dispatchAction}
        />
      ) : null}

      {(state.phase === "turn_end" || state.phase === "roll") && isMyTurn ? (
        <div className="rounded-2xl border border-emerald-400/20 bg-emerald-950/50 p-5">
          <div>
            <button
              type="button"
              onClick={() => setTradeOpen((open) => !open)}
              className="text-sm font-medium text-emerald-200 hover:text-white"
            >
              {tradeOpen ? "Hide trade" : "Propose trade"}
            </button>
            {tradeOpen ? (
              <div className="mt-3 space-y-2">
                    <select
                      value={tradeTarget}
                      onChange={(event) => {
                        setTradeTarget(event.target.value);
                        setRequestJailCardKeys([]);
                      }}
                      className="w-full rounded-lg border border-emerald-400/20 bg-emerald-900/40 px-3 py-2 text-sm text-emerald-50"
                    >
                      <option value="">Select player</option>
                      {state.players
                        .filter(
                          (player) =>
                            player.playerId !== sessionUserId &&
                            !player.bankrupt,
                        )
                        .map((player) => (
                          <option key={player.playerId} value={player.playerId}>
                            {playerNames.get(player.playerId) ?? "Player"}
                          </option>
                        ))}
                    </select>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                      <div className="rounded-lg border border-red-400/20 bg-red-950/20 p-3">
                        <p className="text-xs font-semibold tracking-wide text-red-200/90 uppercase">
                          You give
                        </p>
                        <label className="mt-2 block text-xs text-emerald-200/70">
                          Cash
                          <input
                            type="number"
                            min={0}
                            value={offerCash}
                            onChange={(event) =>
                              setOfferCash(Number(event.target.value))
                            }
                            className="mt-1 w-full rounded border border-emerald-400/20 bg-emerald-900/40 px-2 py-1 text-sm"
                          />
                        </label>
                        <p className="mt-3 text-xs text-emerald-200/70">
                          Properties
                        </p>
                        <div className="mt-1 max-h-28 space-y-1 overflow-y-auto">
                          {myProperties.length ? (
                            myProperties.map((spaceId) => (
                              <label
                                key={`offer-${spaceId}`}
                                className="flex items-center gap-2 text-xs text-emerald-100"
                              >
                                <input
                                  type="checkbox"
                                  checked={offerProperties.includes(spaceId)}
                                  onChange={() =>
                                    toggleProperty(
                                      spaceId,
                                      offerProperties,
                                      setOfferProperties,
                                    )
                                  }
                                />
                                {BOARD_SPACES.find((s) => s.id === spaceId)
                                  ?.name ?? spaceId}
                                {state.mortgaged[spaceId] ? " (M)" : ""}
                              </label>
                            ))
                          ) : (
                            <p className="text-xs text-emerald-200/40">
                              None available
                            </p>
                          )}
                        </div>
                        {myHasJailCards ? (
                          <div className="mt-3">
                            <p className="text-xs text-emerald-200/70">
                              Audit cards
                            </p>
                            <JailCardCheckboxList
                              inventory={myTradableInventory}
                              prefix="offer"
                              selectedKeys={validOfferJailCardKeys}
                              onToggle={(key) => {
                                setOfferJailCardKeys((prev) => {
                                  const valid = sanitizeJailCardKeys(
                                    prev,
                                    myTradableInventory,
                                    "offer",
                                  );
                                  return valid.includes(key)
                                    ? valid.filter((entry) => entry !== key)
                                    : [...valid, key];
                                });
                              }}
                            />
                          </div>
                        ) : null}
                      </div>

                      <div className="rounded-lg border border-emerald-400/25 bg-emerald-900/20 p-3">
                        <p className="text-xs font-semibold tracking-wide text-emerald-200/90 uppercase">
                          You receive
                        </p>
                        <label className="mt-2 block text-xs text-emerald-200/70">
                          Cash
                          <input
                            type="number"
                            min={0}
                            value={requestCash}
                            onChange={(event) =>
                              setRequestCash(Number(event.target.value))
                            }
                            className="mt-1 w-full rounded border border-emerald-400/20 bg-emerald-900/40 px-2 py-1 text-sm"
                            disabled={!tradeTarget}
                          />
                        </label>
                        <p className="mt-3 text-xs text-emerald-200/70">
                          Properties
                          {tradeTarget
                            ? ` from ${playerNames.get(tradeTarget) ?? "player"}`
                            : ""}
                        </p>
                        <div className="mt-1 max-h-28 space-y-1 overflow-y-auto">
                          {!tradeTarget ? (
                            <p className="text-xs text-emerald-200/40">
                              Select a player first
                            </p>
                          ) : targetProperties.length ? (
                            targetProperties.map((spaceId) => (
                              <label
                                key={`request-${spaceId}`}
                                className="flex items-center gap-2 text-xs text-emerald-100"
                              >
                                <input
                                  type="checkbox"
                                  checked={requestProperties.includes(spaceId)}
                                  onChange={() =>
                                    toggleProperty(
                                      spaceId,
                                      requestProperties,
                                      setRequestProperties,
                                    )
                                  }
                                />
                                {BOARD_SPACES.find((s) => s.id === spaceId)
                                  ?.name ?? spaceId}
                                {state.mortgaged[spaceId] ? " (M)" : ""}
                              </label>
                            ))
                          ) : (
                            <p className="text-xs text-emerald-200/40">
                              None available
                            </p>
                          )}
                        </div>
                        {tradeTarget && targetHasJailCards ? (
                          <div className="mt-3">
                            <p className="text-xs text-emerald-200/70">
                              Audit cards from{" "}
                              {playerNames.get(tradeTarget) ?? "player"}
                            </p>
                            <JailCardCheckboxList
                              inventory={targetTradableInventory}
                              prefix="request"
                              selectedKeys={validRequestJailCardKeys}
                              onToggle={(key) => {
                                setRequestJailCardKeys((prev) => {
                                  const valid = sanitizeJailCardKeys(
                                    prev,
                                    targetTradableInventory,
                                    "request",
                                  );
                                  return valid.includes(key)
                                    ? valid.filter((entry) => entry !== key)
                                    : [...valid, key];
                                });
                              }}
                            />
                          </div>
                        ) : null}
                      </div>
                    </div>
                    {tradeTarget && mortgageAssumeCost(requestProperties) > 0 ? (
                      <p className="text-xs text-amber-200/80">
                        You would pay $
                        {mortgageAssumeCost(requestProperties)} to assume
                        mortgaged properties you receive.
                      </p>
                    ) : null}
                    <ActionButton
                      label="Send trade offer"
                      disabled={isActionPending || !tradeTarget}
                      onClick={() => {
                        void dispatchAction({
                          type: "propose_trade",
                          toPlayerId: tradeTarget,
                          offerCash,
                          requestCash,
                          offerProperties: offerProperties.filter(
                            (id) => state.ownership[id] === sessionUserId,
                          ),
                          requestProperties: requestProperties.filter(
                            (id) => state.ownership[id] === tradeTarget,
                          ),
                          offerAuditCards: jailCardsToCountsFromInventory(
                            offerJailCardKeys,
                            myTradableInventory,
                            "offer",
                          ),
                          requestAuditCards: jailCardsToCountsFromInventory(
                            requestJailCardKeys,
                            targetTradableInventory,
                            "request",
                          ),
                        });
                        setTradeOpen(false);
                        resetTradeForm();
                      }}
                    />
                  </div>
                ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function jailCardInventoryForTrade(
  inventory: AuditCardInventory | undefined,
  counts: { wildcard: number; bailout_fund: number },
): AuditCardInventory | undefined {
  if (counts.wildcard === 0 && counts.bailout_fund === 0) {
    return undefined;
  }

  const inv = inventory ?? { wildcard: [], bailout_fund: [] };

  return {
    wildcard: inv.wildcard.slice(-counts.wildcard),
    bailout_fund: inv.bailout_fund.slice(-counts.bailout_fund),
  };
}

function TradeSidePanel({
  title,
  cash,
  properties,
  cards,
  mortgaged,
  variant,
}: {
  title: string;
  cash: number;
  properties: string[];
  cards: { wildcard: number; bailout_fund: number };
  mortgaged: Record<string, boolean>;
  variant: "give" | "receive";
}) {
  const cardLine = formatAuditCardCounts(cards);
  const borderClass =
    variant === "give"
      ? "border-red-400/20 bg-red-950/20"
      : "border-emerald-400/25 bg-emerald-900/20";
  const titleClass =
    variant === "give" ? "text-red-200/90" : "text-emerald-200/90";
  const isEmpty = cash === 0 && properties.length === 0 && cardLine === null;

  return (
    <div className={`rounded-lg border p-3 ${borderClass}`}>
      <p
        className={`text-xs font-semibold tracking-wide uppercase ${titleClass}`}
      >
        {title}
      </p>
      {isEmpty ? (
        <p className="mt-2 text-xs text-emerald-200/40">Nothing</p>
      ) : (
        <ul className="mt-2 space-y-1 text-xs text-emerald-100/90">
          {cash > 0 ? <li>${cash.toLocaleString()} cash</li> : null}
          {properties.map((id) => (
            <li key={id}>
              {BOARD_SPACES.find((s) => s.id === id)?.name ?? id}
              {mortgaged[id] ? " (mortgaged)" : ""}
            </li>
          ))}
          {cardLine ? <li>{cardLine}</li> : null}
        </ul>
      )}
    </div>
  );
}

function formatAuditCardCounts(counts: {
  wildcard: number;
  bailout_fund: number;
}): string | null {
  const parts: string[] = [];

  if (counts.wildcard > 0) {
    parts.push(
      `${counts.wildcard} Wildcard${counts.wildcard === 1 ? "" : "s"}`,
    );
  }

  if (counts.bailout_fund > 0) {
    parts.push(
      `${counts.bailout_fund} Bailout Fund card${counts.bailout_fund === 1 ? "" : "s"}`,
    );
  }

  return parts.length > 0 ? parts.join(", ") : null;
}

function jailCardKey(prefix: string, deck: CardDeck, slot: number) {
  return `${prefix}:${deck}:${slot}`;
}

function sanitizeJailCardKeys(
  keys: string[],
  inventory: AuditCardInventory | undefined,
  prefix: string,
): string[] {
  if (!inventory) {
    return [];
  }

  return keys.filter((key) => {
    if (!key.startsWith(`${prefix}:`)) {
      return false;
    }

    const parts = key.split(":");
    const deck = parts[1];
    const slot = Number(parts[2]);

    if (deck !== "wildcard" && deck !== "bailout_fund") {
      return false;
    }

    if (!Number.isInteger(slot) || slot < 0) {
      return false;
    }

    return slot < (inventory[deck] ?? []).length;
  });
}

function countJailCardsByDeck(keys: string[], deck: CardDeck): number {
  return keys.filter((key) => key.includes(`:${deck}:`)).length;
}

function jailCardsToCountsFromInventory(
  keys: string[],
  inventory: AuditCardInventory | undefined,
  prefix: string,
) {
  const validKeys = sanitizeJailCardKeys(keys, inventory, prefix);
  return {
    wildcard: countJailCardsByDeck(validKeys, "wildcard"),
    bailout_fund: countJailCardsByDeck(validKeys, "bailout_fund"),
  };
}

function jailCardLabel(deck: CardDeck, cardIndex: number, slot: number) {
  const definition = DECK_DEFINITIONS[deck][cardIndex];
  const deckLabel = DECK_LABELS[deck];

  if (definition?.effect.type === "get_out_of_audit_free") {
    return `${deckLabel} — Get out of Audit free`;
  }

  return `${deckLabel} card ${slot + 1}`;
}

function JailCardCheckboxList({
  inventory,
  prefix,
  selectedKeys,
  onToggle,
}: {
  inventory: AuditCardInventory | undefined;
  prefix: string;
  selectedKeys: string[];
  onToggle: (key: string) => void;
}) {
  if (!inventory) {
    return null;
  }

  const decks: CardDeck[] = ["wildcard", "bailout_fund"];

  return (
    <div className="mt-1 max-h-28 space-y-2 overflow-y-auto">
      {decks.map((deck) => {
        const slots = inventory[deck] ?? [];
        if (!slots.length) {
          return null;
        }

        return (
          <div key={`${prefix}-${deck}`}>
            <p className="text-[0.65rem] font-semibold tracking-wide text-emerald-300/70 uppercase">
              {DECK_LABELS[deck]}
            </p>
            <div className="mt-0.5 space-y-1">
              {slots.map((cardIndex, slot) => {
                const key = jailCardKey(prefix, deck, slot);
                return (
                  <label
                    key={key}
                    className="flex items-start gap-2 text-xs text-emerald-100"
                  >
                    <input
                      type="checkbox"
                      className="mt-0.5"
                      checked={selectedKeys.includes(key)}
                      onChange={() => onToggle(key)}
                    />
                    <span>{jailCardLabel(deck, cardIndex, slot)}</span>
                  </label>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ActionButton({
  label,
  onClick,
  disabled,
  variant = "primary",
  icon,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  variant?: "primary" | "secondary";
  icon?: React.ReactNode;
}) {
  const className =
    variant === "primary"
      ? "inline-flex items-center gap-2 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-emerald-950 transition hover:bg-emerald-50 disabled:opacity-60 sm:text-sm sm:px-4 sm:py-2"
      : "inline-flex items-center gap-2 rounded-lg border border-emerald-400/30 px-3 py-1.5 text-xs font-medium text-emerald-100 transition hover:bg-emerald-900/60 disabled:opacity-60 sm:text-sm sm:px-4 sm:py-2";

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={className}
    >
      {icon}
      {label}
    </button>
  );
}
