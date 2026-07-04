"use client";

import { BOARD_SPACES, getPropertyMeta } from "@repo/shared";
import type { GameAction, GameState } from "@repo/types";
import { useState } from "react";
import { DiceIcon } from "./game-board/board-icons";

interface GameActionsPanelProps {
  state: GameState;
  sessionUserId: string;
  playerNames: Map<string, string>;
  isMyTurn: boolean;
  isActionPending: boolean;
  dispatchAction: (action: GameAction) => Promise<void>;
}

const phaseLabels: Record<GameState["phase"], string> = {
  roll: "Roll the dice to move",
  jail_decision: "In jail — pay, use a card, or roll for doubles",
  buy_decision: "Buy, auction, or pass on this property",
  auction: "Place a bid or pass",
  card_decision: "Resolve your card",
  rent_decision: "Raise cash to pay rent",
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
  const [offerProperty, setOfferProperty] = useState("");
  const [requestProperty, setRequestProperty] = useState("");
  const [bidAmount, setBidAmount] = useState(1);

  const myPlayer = state.players.find((p) => p.playerId === sessionUserId);
  const pendingTrade = state.pendingTrade;
  const isAuctionTurn =
    state.phase === "auction" &&
    state.auction?.activeBidderId === sessionUserId;
  const canAct = isMyTurn || isAuctionTurn;
  const myProperties = Object.entries(state.ownership)
    .filter(([, ownerId]) => ownerId === sessionUserId)
    .map(([spaceId]) => spaceId)
    .filter((spaceId) => (state.buildings[spaceId] ?? 0) === 0);

  const buildableProperties = myProperties.filter((spaceId) => {
    const space = BOARD_SPACES.find((entry) => entry.id === spaceId);
    return space?.kind === "property";
  });

  const mortgagableProperties = myProperties.filter((spaceId) => {
    const space = BOARD_SPACES.find((entry) => entry.id === spaceId);
    if (!space?.group || space.kind !== "property") {
      return true;
    }

    const groupSpaces = BOARD_SPACES.filter(
      (entry) => entry.group === space.group && entry.kind === "property",
    );

    return groupSpaces.every((entry) => (state.buildings[entry.id] ?? 0) === 0);
  });

  const unmortgagable = Object.entries(state.ownership)
    .filter(
      ([spaceId, ownerId]) =>
        ownerId === sessionUserId && state.mortgaged[spaceId],
    )
    .map(([spaceId]) => spaceId);

  const sellableProperties = buildableProperties.filter(
    (spaceId) => (state.buildings[spaceId] ?? 0) > 0,
  );

  const jailCards = state.jailCards[sessionUserId];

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

    return (
      <div className="rounded-2xl border border-amber-400/30 bg-emerald-950/50 p-5">
        <h2 className="text-lg font-semibold text-white">Trade offer</h2>
        <p className="mt-2 text-sm text-emerald-100/80">
          {fromName} offers ${pendingTrade.fromCash} +{" "}
          {pendingTrade.fromProperties.length || "no"} properties for $
          {pendingTrade.toCash} + {pendingTrade.toProperties.length || "no"}{" "}
          properties from {toName}.
        </p>
        <ul className="mt-2 space-y-1 text-xs text-emerald-200/70">
          {pendingTrade.fromProperties.map((id) => (
            <li key={id}>
              Give: {BOARD_SPACES.find((s) => s.id === id)?.name ?? id}
            </li>
          ))}
          {pendingTrade.toProperties.map((id) => (
            <li key={id}>
              Receive: {BOARD_SPACES.find((s) => s.id === id)?.name ?? id}
            </li>
          ))}
        </ul>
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
    return (
      <p className="rounded-2xl border border-emerald-400/10 bg-emerald-950/30 px-4 py-3 text-sm text-emerald-200/70">
        You are bankrupt.
      </p>
    );
  }

  if (!canAct && state.phase !== "card_decision" && !pendingTrade) {
    return (
      <p className="rounded-2xl border border-emerald-400/10 bg-emerald-950/30 px-4 py-3 text-sm text-emerald-200/70">
        Waiting for{" "}
        {playerNames.get(
          state.players[state.currentTurnIndex]?.playerId ?? "",
        ) ?? "another player"}
        ...
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-emerald-400/20 bg-emerald-950/50 p-5">
        <h2 className="text-lg font-semibold text-white">Your turn</h2>
        <p className="mt-1 text-sm text-emerald-200/70">
          {phaseLabels[state.phase]}
        </p>

        {state.pendingCard ? (
          <div className="mt-4 rounded-lg border border-sky-400/30 bg-sky-950/30 p-3">
            <p className="text-xs font-semibold tracking-wider text-sky-200/80 uppercase">
              {state.pendingCard.deck === "chance"
                ? "Chance"
                : "Community Chest"}
            </p>
            <p className="mt-2 text-sm text-emerald-50">
              {state.pendingCard.text}
            </p>
          </div>
        ) : null}

        <div className="mt-4 flex flex-wrap gap-2">
          {state.phase === "roll" ? (
            <ActionButton
              label={isActionPending ? "Rolling..." : "Roll dice"}
              disabled={isActionPending}
              onClick={() => dispatchAction({ type: "roll_dice" })}
              icon={<DiceIcon className="h-4 w-4" />}
            />
          ) : null}

          {state.phase === "jail_decision" ? (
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
              {jailCards?.chance ? (
                <ActionButton
                  label="Use Chance jail card"
                  variant="secondary"
                  disabled={isActionPending}
                  onClick={() =>
                    dispatchAction({ type: "use_jail_card", deck: "chance" })
                  }
                />
              ) : null}
              {jailCards?.community ? (
                <ActionButton
                  label="Use Chest jail card"
                  variant="secondary"
                  disabled={isActionPending}
                  onClick={() =>
                    dispatchAction({ type: "use_jail_card", deck: "community" })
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

          {state.phase === "rent_decision" && state.pendingRent ? (
            <>
              <p className="w-full text-sm text-emerald-100/80">
                You owe ${state.pendingRent.amount} rent on{" "}
                {BOARD_SPACES.find((s) => s.id === state.pendingRent?.spaceId)
                  ?.name ?? "property"}
                . Sell or mortgage assets, then pay.
              </p>
              <ActionButton
                label={`Pay $${state.pendingRent.amount} rent`}
                disabled={
                  isActionPending ||
                  (myPlayer?.cash ?? 0) < state.pendingRent.amount
                }
                onClick={() => dispatchAction({ type: "pay_rent" })}
              />
            </>
          ) : null}

          {state.phase === "card_decision" ? (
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
        state.phase === "rent_decision") &&
      (isMyTurn || state.phase === "rent_decision") ? (
        <div className="rounded-2xl border border-emerald-400/20 bg-emerald-950/50 p-5">
          <h3 className="text-sm font-semibold text-white">Properties</h3>
          <p className="mt-1 text-xs text-emerald-200/60">
            Houses: {state.houseSupply} left · Hotels: {state.hotelSupply} left
          </p>

          {buildableProperties.length > 0 && state.phase !== "rent_decision" ? (
            <div className="mt-3">
              <p className="text-xs text-emerald-200/70">
                Build (+1 house / hotel)
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {buildableProperties.map((spaceId) => {
                  const space = BOARD_SPACES.find(
                    (entry) => entry.id === spaceId,
                  );
                  const level = state.buildings[spaceId] ?? 0;
                  const meta = getPropertyMeta(spaceId);
                  return (
                    <ActionButton
                      key={`build-${spaceId}`}
                      label={`${space?.name ?? spaceId} (${level === 5 ? "H" : level}) $${meta?.houseCost ?? "?"}`}
                      variant="secondary"
                      disabled={isActionPending}
                      onClick={() =>
                        dispatchAction({ type: "build_house", spaceId })
                      }
                    />
                  );
                })}
              </div>
            </div>
          ) : null}

          {sellableProperties.length > 0 ? (
            <div className="mt-3">
              <p className="text-xs text-emerald-200/70">
                Sell building (half price back)
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {sellableProperties.map((spaceId) => {
                  const space = BOARD_SPACES.find(
                    (entry) => entry.id === spaceId,
                  );
                  const level = state.buildings[spaceId] ?? 0;
                  return (
                    <ActionButton
                      key={`sell-${spaceId}`}
                      label={`${space?.name ?? spaceId} (${level === 5 ? "hotel" : `${level}h`})`}
                      variant="secondary"
                      disabled={isActionPending}
                      onClick={() =>
                        dispatchAction({ type: "sell_house", spaceId })
                      }
                    />
                  );
                })}
              </div>
            </div>
          ) : null}

          {mortgagableProperties.length > 0 ? (
            <div className="mt-3">
              <p className="text-xs text-emerald-200/70">
                Mortgage (50% value)
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {mortgagableProperties.map((spaceId) => {
                  const space = BOARD_SPACES.find(
                    (entry) => entry.id === spaceId,
                  );
                  return (
                    <ActionButton
                      key={`mortgage-${spaceId}`}
                      label={space?.name ?? spaceId}
                      variant="secondary"
                      disabled={isActionPending}
                      onClick={() =>
                        dispatchAction({ type: "mortgage_property", spaceId })
                      }
                    />
                  );
                })}
              </div>
            </div>
          ) : null}

          {unmortgagable.length > 0 ? (
            <div className="mt-3">
              <p className="text-xs text-emerald-200/70">
                Unmortgage (+10% interest)
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {unmortgagable.map((spaceId) => {
                  const space = BOARD_SPACES.find(
                    (entry) => entry.id === spaceId,
                  );
                  return (
                    <ActionButton
                      key={`unmortgage-${spaceId}`}
                      label={space?.name ?? spaceId}
                      variant="secondary"
                      disabled={isActionPending}
                      onClick={() =>
                        dispatchAction({ type: "unmortgage_property", spaceId })
                      }
                    />
                  );
                })}
              </div>
            </div>
          ) : null}

          <div className="mt-4 border-t border-emerald-400/10 pt-4">
            {state.phase !== "rent_decision" ? (
              <>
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
                  onChange={(event) => setTradeTarget(event.target.value)}
                  className="w-full rounded-lg border border-emerald-400/20 bg-emerald-900/40 px-3 py-2 text-sm text-emerald-50"
                >
                  <option value="">Select player</option>
                  {state.players
                    .filter(
                      (player) =>
                        player.playerId !== sessionUserId && !player.bankrupt,
                    )
                    .map((player) => (
                      <option key={player.playerId} value={player.playerId}>
                        {playerNames.get(player.playerId) ?? "Player"}
                      </option>
                    ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <label className="text-xs text-emerald-200/70">
                    You offer $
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
                  <label className="text-xs text-emerald-200/70">
                    You want $
                    <input
                      type="number"
                      min={0}
                      value={requestCash}
                      onChange={(event) =>
                        setRequestCash(Number(event.target.value))
                      }
                      className="mt-1 w-full rounded border border-emerald-400/20 bg-emerald-900/40 px-2 py-1 text-sm"
                    />
                  </label>
                </div>
                <select
                  value={offerProperty}
                  onChange={(event) => setOfferProperty(event.target.value)}
                  className="w-full rounded-lg border border-emerald-400/20 bg-emerald-900/40 px-3 py-2 text-sm text-emerald-50"
                >
                  <option value="">Property you offer (optional)</option>
                  {myProperties.map((spaceId) => (
                    <option key={spaceId} value={spaceId}>
                      {BOARD_SPACES.find((s) => s.id === spaceId)?.name ??
                        spaceId}
                    </option>
                  ))}
                </select>
                <select
                  value={requestProperty}
                  onChange={(event) => setRequestProperty(event.target.value)}
                  className="w-full rounded-lg border border-emerald-400/20 bg-emerald-900/40 px-3 py-2 text-sm text-emerald-50"
                >
                  <option value="">Property you want (optional)</option>
                  {targetProperties.map((spaceId) => (
                    <option key={spaceId} value={spaceId}>
                      {BOARD_SPACES.find((s) => s.id === spaceId)?.name ??
                        spaceId}
                    </option>
                  ))}
                </select>
                <ActionButton
                  label="Send trade offer"
                  disabled={isActionPending || !tradeTarget}
                  onClick={() => {
                    void dispatchAction({
                      type: "propose_trade",
                      toPlayerId: tradeTarget,
                      offerCash,
                      requestCash,
                      offerProperties: offerProperty ? [offerProperty] : [],
                      requestProperties: requestProperty
                        ? [requestProperty]
                        : [],
                    });
                    setTradeOpen(false);
                  }}
                />
              </div>
            ) : null}
              </>
            ) : null}
          </div>
        </div>
      ) : null}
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
