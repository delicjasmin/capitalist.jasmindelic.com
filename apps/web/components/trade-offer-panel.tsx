import { computeMortgageAssumeCost } from "@repo/engine";
import { getPlayerProperties, sortSpacesByGroup } from "@repo/engine/properties";
import { BOARD_BY_ID } from "@repo/shared";
import {
  AuditReleaseFlags,
  CARD_DECKS,
  CardDeck,
  GameAction,
  GameState,
  PurchasableSpace,
  TradeOffer,
} from "@repo/types";
import { Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { GROUP_COLORS } from "./game-board/board-layout";
import {
  BoardActionButton,
  type OverlayEntry,
} from "./game-board/board-overlay-shell";

interface UseTradeOfferOverlayArgs {
  dispatchAction: (action: GameAction) => Promise<void>;
  isActionPending: boolean;
  isAnimating: boolean;
  playerNames: Map<string, string>;
  sessionUserId: string;
  state: GameState;
}

type TradeFormState = {
  offerCash: number;
  requestCash: number;
  offerProperties: string[];
  requestProperties: string[];
  offerAuditRelease: AuditReleaseFlags;
  requestAuditRelease: AuditReleaseFlags;
};

const EMPTY_AUDIT_RELEASE: AuditReleaseFlags = {
  wildcard: false,
  bailout_fund: false,
};

const EMPTY_TRADE_FORM: TradeFormState = {
  offerCash: 0,
  requestCash: 0,
  offerProperties: [],
  requestProperties: [],
  offerAuditRelease: { ...EMPTY_AUDIT_RELEASE },
  requestAuditRelease: { ...EMPTY_AUDIT_RELEASE },
};

const RELEASE_LABELS: Record<CardDeck, string> = {
  wildcard: "Wildcard release",
  bailout_fund: "Bailout release",
};

function clampTradeCash(value: number, max: number): number {
  if (!Number.isFinite(value) || value < 0) {
    return 0;
  }

  return Math.min(Math.floor(value), Math.max(0, max));
}

function sanitizeAuditRelease(
  flags: AuditReleaseFlags,
  holderId: string | null | undefined,
  holders: GameState["auditReleaseHolder"],
): AuditReleaseFlags {
  if (!holderId) {
    return { ...EMPTY_AUDIT_RELEASE };
  }

  return {
    wildcard: flags.wildcard && holders.wildcard === holderId,
    bailout_fund: flags.bailout_fund && holders.bailout_fund === holderId,
  };
}

function playerHoldsRelease(
  holders: GameState["auditReleaseHolder"],
  playerId: string | null | undefined,
): boolean {
  if (!playerId) {
    return false;
  }

  return holders.wildcard === playerId || holders.bailout_fund === playerId;
}

function formatAuditRelease(flags: AuditReleaseFlags): string | null {
  const parts: string[] = [];

  if (flags.wildcard) {
    parts.push(RELEASE_LABELS.wildcard);
  }

  if (flags.bailout_fund) {
    parts.push(RELEASE_LABELS.bailout_fund);
  }

  return parts.length > 0 ? parts.join(", ") : null;
}

export function useTradeOfferOverlay({
  dispatchAction,
  isActionPending,
  isAnimating,
  sessionUserId,
  state,
  playerNames,
}: UseTradeOfferOverlayArgs): OverlayEntry | null {
  const [form, setForm] = useState<TradeFormState>(EMPTY_TRADE_FORM);
  const [settledTrade, setSettledTrade] = useState<{
    trade: TradeOffer;
    outcome: "accepted" | "declined";
  } | null>(null);
  const prevPendingTrade = useRef(state.pendingTrade);
  const prevTradeDraft = useRef(state.tradeDraft);

  const pendingTrade = state.pendingTrade;
  const tradeDraft = state.tradeDraft;
  const isCounterDraft = tradeDraft?.isCounter ?? false;
  const targetPlayerId = tradeDraft?.toPlayerId ?? null;
  const isDraftProposer = tradeDraft?.fromPlayerId === sessionUserId;
  const isCounterTarget =
    isCounterDraft && tradeDraft?.toPlayerId === sessionUserId;
  const open =
    !isAnimating &&
    (!!pendingTrade || (!!tradeDraft && (isDraftProposer || isCounterTarget)));

  function resetTradeForm() {
    setForm(EMPTY_TRADE_FORM);
  }

  const myCash =
    state.players.find((player) => player.playerId === sessionUserId)?.cash ??
    0;
  const partnerCash = targetPlayerId
    ? (state.players.find((player) => player.playerId === targetPlayerId)
        ?.cash ?? 0)
    : 0;
  const offerCash = clampTradeCash(form.offerCash, myCash);
  const requestCash = clampTradeCash(form.requestCash, partnerCash);

  const selectedOfferProperties = form.offerProperties.filter(
    (id) => state.ownership[id] === sessionUserId,
  );
  const selectedRequestProperties = targetPlayerId
    ? form.requestProperties.filter(
        (id) => state.ownership[id] === targetPlayerId,
      )
    : [];

  useEffect(() => {
    const hadPending = prevPendingTrade.current;
    const hadDraft = prevTradeDraft.current;
    prevPendingTrade.current = state.pendingTrade;
    prevTradeDraft.current = state.tradeDraft;

    if (state.pendingTrade) {
      setSettledTrade(null);
    } else if (hadPending) {
      const action = state.lastActionType;
      const viewerIsProposer = hadPending.fromPlayerId === sessionUserId;
      if (
        !(action === "reject_trade" && viewerIsProposer) &&
        (action === "accept_trade" || action === "reject_trade")
      ) {
        setSettledTrade({
          trade: hadPending,
          outcome: action === "accept_trade" ? "accepted" : "declined",
        });
      }
    }

    if (hadPending && !state.pendingTrade && !state.tradeDraft) {
      resetTradeForm();
      return;
    }

    const prefilled = state.tradeDraft?.prefilled;
    if (
      hadPending &&
      !state.pendingTrade &&
      prefilled &&
      state.tradeDraft?.fromPlayerId === sessionUserId
    ) {
      seedFormFromPending({
        fromPlayerId: state.tradeDraft.fromPlayerId,
        ...prefilled,
      });
      return;
    }

    if (hadDraft && !state.tradeDraft) {
      resetTradeForm();
    }
  }, [state.pendingTrade, state.tradeDraft, state.lastActionType, sessionUserId]);

  useEffect(() => {
    if (!settledTrade) {
      return;
    }
    if (state.phase !== "turn_end") {
      setSettledTrade(null);
      return;
    }
    const timer = window.setTimeout(() => setSettledTrade(null), 1800);
    return () => window.clearTimeout(timer);
  }, [settledTrade, state.phase]);

  const myProperties = sortSpacesByGroup(
    getPlayerProperties(state, sessionUserId).filter(
      (space) => (state.buildings[space.id] ?? 0) === 0,
    ),
  );

  const validOfferAuditRelease = sanitizeAuditRelease(
    form.offerAuditRelease,
    sessionUserId,
    state.auditReleaseHolder,
  );
  const validRequestAuditRelease = sanitizeAuditRelease(
    form.requestAuditRelease,
    targetPlayerId,
    state.auditReleaseHolder,
  );
  const myHasRelease = playerHoldsRelease(
    state.auditReleaseHolder,
    sessionUserId,
  );
  const targetHasRelease = playerHoldsRelease(
    state.auditReleaseHolder,
    targetPlayerId,
  );

  function toggleFormList(
    key: "offerProperties" | "requestProperties",
    spaceId: string,
  ) {
    setForm((prev) => ({
      ...prev,
      [key]: prev[key].includes(spaceId)
        ? prev[key].filter((id) => id !== spaceId)
        : [...prev[key], spaceId],
    }));
  }

  function toggleAuditRelease(
    side: "offerAuditRelease" | "requestAuditRelease",
    deck: CardDeck,
  ) {
    setForm((prev) => ({
      ...prev,
      [side]: {
        ...prev[side],
        [deck]: !prev[side][deck],
      },
    }));
  }

  function seedFormFromPending(trade: TradeOffer) {
    const isRecipient = trade.toPlayerId === sessionUserId;
    const give = isRecipient
      ? {
          cash: trade.toCash,
          properties: trade.toProperties,
          auditRelease: trade.toAuditRelease,
        }
      : {
          cash: trade.fromCash,
          properties: trade.fromProperties,
          auditRelease: trade.fromAuditRelease,
        };
    const receive = isRecipient
      ? {
          cash: trade.fromCash,
          properties: trade.fromProperties,
          auditRelease: trade.fromAuditRelease,
        }
      : {
          cash: trade.toCash,
          properties: trade.toProperties,
          auditRelease: trade.toAuditRelease,
        };

    setForm({
      offerCash: give.cash,
      requestCash: receive.cash,
      offerProperties: [...give.properties],
      requestProperties: [...receive.properties],
      offerAuditRelease: { ...give.auditRelease },
      requestAuditRelease: { ...receive.auditRelease },
    });
  }

  const targetProperties = targetPlayerId
    ? sortSpacesByGroup(
        getPlayerProperties(state, targetPlayerId).filter(
          (space) => (state.buildings[space.id] ?? 0) === 0,
        ),
      )
    : [];

  if (!pendingTrade && settledTrade) {
    const trade = settledTrade.trade;
    const fromName = playerNames.get(trade.fromPlayerId) ?? "Player";
    const toName = playerNames.get(trade.toPlayerId) ?? "Player";
    const viewerInTrade =
      trade.fromPlayerId === sessionUserId ||
      trade.toPlayerId === sessionUserId;
    const viewerGives =
      trade.fromPlayerId === sessionUserId
        ? {
            cash: trade.fromCash,
            properties: trade.fromProperties,
            auditRelease: trade.fromAuditRelease,
          }
        : {
            cash: trade.toCash,
            properties: trade.toProperties,
            auditRelease: trade.toAuditRelease,
          };
    const viewerReceives =
      trade.fromPlayerId === sessionUserId
        ? {
            cash: trade.toCash,
            properties: trade.toProperties,
            auditRelease: trade.toAuditRelease,
          }
        : {
            cash: trade.fromCash,
            properties: trade.fromProperties,
            auditRelease: trade.fromAuditRelease,
          };

    return {
      key: "trade-settled",
      title:
        settledTrade.outcome === "accepted"
          ? "Trade accepted"
          : "Trade declined",
      subtitle: `${fromName} and ${toName}`,
      tone: "paper",
      interaction: "passThrough",
      body: (
        <div className="space-y-2.5">
          <TradePanel
            title={viewerInTrade ? "You give" : `${fromName} gives`}
            cash={viewerInTrade ? viewerGives.cash : trade.fromCash}
            properties={
              viewerInTrade ? viewerGives.properties : trade.fromProperties
            }
            auditRelease={
              viewerInTrade ? viewerGives.auditRelease : trade.fromAuditRelease
            }
            mortgaged={state.mortgaged}
            variant="give"
          />
          <TradePanel
            title={viewerInTrade ? "You receive" : `${fromName} receives`}
            cash={viewerInTrade ? viewerReceives.cash : trade.toCash}
            properties={
              viewerInTrade ? viewerReceives.properties : trade.toProperties
            }
            auditRelease={
              viewerInTrade
                ? viewerReceives.auditRelease
                : trade.toAuditRelease
            }
            mortgaged={state.mortgaged}
            variant="receive"
          />
        </div>
      ),
    };
  }

  if (pendingTrade) {
    if (!open) {
      return null;
    }
    const isRecipient = pendingTrade.toPlayerId === sessionUserId;
    const isProposer = pendingTrade.fromPlayerId === sessionUserId;
    const fromName = playerNames.get(pendingTrade.fromPlayerId) ?? "Player";
    const toName = playerNames.get(pendingTrade.toPlayerId) ?? "Player";
    const partnerName = isRecipient ? fromName : isProposer ? toName : null;

    const myGive = isRecipient
      ? {
          cash: pendingTrade.toCash,
          properties: pendingTrade.toProperties,
          auditRelease: pendingTrade.toAuditRelease,
        }
      : {
          cash: pendingTrade.fromCash,
          properties: pendingTrade.fromProperties,
          auditRelease: pendingTrade.fromAuditRelease,
        };

    const myReceive = isRecipient
      ? {
          cash: pendingTrade.fromCash,
          properties: pendingTrade.fromProperties,
          auditRelease: pendingTrade.fromAuditRelease,
        }
      : {
          cash: pendingTrade.toCash,
          properties: pendingTrade.toProperties,
          auditRelease: pendingTrade.toAuditRelease,
        };

    const mortgageCost = isRecipient
      ? computeMortgageAssumeCost(state, pendingTrade.fromProperties)
      : isProposer
        ? computeMortgageAssumeCost(state, pendingTrade.toProperties)
        : 0;

    return {
      key: "trade-pending",
      title: "Trade offer",
      subtitle: isRecipient
        ? `${fromName} sent you a trade offer.`
        : isProposer
          ? `Waiting for ${toName} to respond.`
          : `${fromName} proposed a trade with ${toName}.`,
      tone: "paper",
      interaction: "passThrough",
      footer: (
        <>
          {isRecipient ? (
            <>
              <BoardActionButton
                label="Accept"
                disabled={isActionPending}
                onClick={() => void dispatchAction({ type: "accept_trade" })}
              />
              <BoardActionButton
                label="Counter"
                variant="neutral"
                disabled={isActionPending}
                onClick={() => {
                  seedFormFromPending(pendingTrade);
                  void dispatchAction({ type: "counter_offer" });
                }}
              />
              <BoardActionButton
                label="Reject"
                variant="danger"
                disabled={isActionPending}
                onClick={() => void dispatchAction({ type: "reject_trade" })}
              />
            </>
          ) : null}
          {isProposer ? (
            <BoardActionButton
              label="Cancel offer"
              variant="secondary"
              disabled={isActionPending}
              onClick={() => void dispatchAction({ type: "cancel_trade" })}
            />
          ) : null}
        </>
      ),
      body: (
        <>
          <div className="space-y-2.5">
            <TradePanel
              title={
                isRecipient || isProposer ? "You give" : `${fromName} gives`
              }
              cash={myGive.cash}
              properties={myGive.properties}
              auditRelease={myGive.auditRelease}
              mortgaged={state.mortgaged}
              variant="give"
            />
            <TradePanel
              title={
                isRecipient || isProposer
                  ? "You receive"
                  : `${fromName} receives`
              }
              cash={myReceive.cash}
              properties={myReceive.properties}
              auditRelease={myReceive.auditRelease}
              mortgaged={state.mortgaged}
              variant="receive"
            />
          </div>

          {mortgageCost > 0 && (isRecipient || isProposer) ? (
            <p className="text-ink/70 mt-2 text-xs">
              You pay ${mortgageCost} to assume mortgaged properties you
              receive.
            </p>
          ) : null}

          {isRecipient && partnerName ? (
            <p className="text-ink/50 mt-2 text-xs">
              Properties and cards listed under &ldquo;You give&rdquo; come from
              your holdings; &ldquo;You receive&rdquo; is what {partnerName}{" "}
              puts in.
            </p>
          ) : null}
        </>
      ),
    };
  }

  if (!open) {
    return null;
  }

  if (tradeDraft && isCounterTarget && !isDraftProposer) {
    const composerName = playerNames.get(tradeDraft.fromPlayerId) ?? "Player";

    return {
      key: "trade-counter-wait",
      title: "Counter-offer",
      subtitle: `${composerName} is composing a counter-offer.`,
      tone: "paper",
      interaction: "passThrough",
      footer: (
        <BoardActionButton
          label="Cancel"
          variant="secondary"
          disabled={isActionPending}
          onClick={() => void dispatchAction({ type: "cancel_trade" })}
        />
      ),
      body: (
        <p className="text-ink/70 text-xs">
          Your original offer is withdrawn until they send a new one.
        </p>
      ),
    };
  }

  const partnerName = targetPlayerId
    ? (playerNames.get(targetPlayerId) ?? "Player")
    : "Player";
  const partnerMortgageCost = computeMortgageAssumeCost(
    state,
    selectedOfferProperties,
  );
  const myMortgageCost = computeMortgageAssumeCost(
    state,
    selectedRequestProperties,
  );
  const offerHasValue =
    offerCash > 0 ||
    selectedOfferProperties.length > 0 ||
    validOfferAuditRelease.wildcard ||
    validOfferAuditRelease.bailout_fund;
  const requestHasValue =
    requestCash > 0 ||
    selectedRequestProperties.length > 0 ||
    validRequestAuditRelease.wildcard ||
    validRequestAuditRelease.bailout_fund;
  const composeBlockReason = !targetPlayerId
    ? null
    : !offerHasValue || !requestHasValue
      ? "Both players must offer something."
      : requestCash + partnerCash < partnerMortgageCost
        ? `${partnerName} cannot cover $${partnerMortgageCost} to assume mortgaged properties.`
        : myCash + requestCash < myMortgageCost
          ? `You need $${myMortgageCost} (cash on hand plus cash you receive) to assume mortgaged properties.`
          : null;

  return {
    key: "trade-compose",
    title: isCounterDraft ? "Counter-offer" : "Compose trade",
    subtitle: isCounterDraft
      ? `Send a counter-offer to ${partnerName}.`
      : `Offer a trade to ${partnerName}.`,
    tone: "paper",
    interaction: "passThrough",
    footer: (
      <>
        <BoardActionButton
          label={isCounterDraft ? "Send counter" : "Send offer"}
          disabled={isActionPending || !targetPlayerId || !!composeBlockReason}
          onClick={() => {
            if (!targetPlayerId || composeBlockReason) {
              return;
            }
            void dispatchAction({
              type: "propose_trade",
              toPlayerId: targetPlayerId,
              offerCash,
              requestCash,
              offerProperties: selectedOfferProperties,
              requestProperties: selectedRequestProperties,
              offerAuditRelease: validOfferAuditRelease,
              requestAuditRelease: validRequestAuditRelease,
            });
          }}
        />
        <BoardActionButton
          label="Cancel"
          variant="secondary"
          disabled={isActionPending}
          onClick={() => void dispatchAction({ type: "cancel_trade" })}
        />
      </>
    ),
    body: (
      <>
        <div className="space-y-3">
          <TradeComposeSection
            title="You give"
            variant="give"
            cash={offerCash}
            cashMax={myCash}
            onCashChange={(value) =>
              setForm((prev) => ({
                ...prev,
                offerCash: clampTradeCash(value, myCash),
              }))
            }
            properties={myProperties}
            selectedProperties={selectedOfferProperties}
            onToggleProperty={(spaceId) =>
              toggleFormList("offerProperties", spaceId)
            }
            mortgaged={state.mortgaged}
            showAuditRelease={myHasRelease}
            heldAuditRelease={{
              wildcard: state.auditReleaseHolder.wildcard === sessionUserId,
              bailout_fund:
                state.auditReleaseHolder.bailout_fund === sessionUserId,
            }}
            selectedAuditRelease={validOfferAuditRelease}
            onToggleAuditRelease={(deck) =>
              toggleAuditRelease("offerAuditRelease", deck)
            }
          />

          <TradeComposeSection
            title={`You receive from ${partnerName}`}
            variant="receive"
            cash={requestCash}
            cashMax={partnerCash}
            onCashChange={(value) =>
              setForm((prev) => ({
                ...prev,
                requestCash: clampTradeCash(value, partnerCash),
              }))
            }
            properties={targetProperties}
            selectedProperties={selectedRequestProperties}
            onToggleProperty={(spaceId) =>
              toggleFormList("requestProperties", spaceId)
            }
            mortgaged={state.mortgaged}
            cashDisabled={!targetPlayerId}
            showAuditRelease={!!targetPlayerId && targetHasRelease}
            heldAuditRelease={
              targetPlayerId
                ? {
                    wildcard:
                      state.auditReleaseHolder.wildcard === targetPlayerId,
                    bailout_fund:
                      state.auditReleaseHolder.bailout_fund === targetPlayerId,
                  }
                : EMPTY_AUDIT_RELEASE
            }
            selectedAuditRelease={validRequestAuditRelease}
            onToggleAuditRelease={(deck) =>
              toggleAuditRelease("requestAuditRelease", deck)
            }
          />
        </div>
        {composeBlockReason ? (
          <p className="mt-2 text-xs text-red-800/80">{composeBlockReason}</p>
        ) : targetPlayerId && myMortgageCost > 0 ? (
          <p className="text-ink/70 mt-2 text-xs">
            You would pay ${myMortgageCost} to assume mortgaged properties you
            receive.
          </p>
        ) : null}
      </>
    ),
  };
}

function TradeComposeSection({
  title,
  variant,
  cash,
  cashMax,
  onCashChange,
  properties,
  selectedProperties,
  onToggleProperty,
  mortgaged,
  cashDisabled,
  showAuditRelease,
  heldAuditRelease,
  selectedAuditRelease,
  onToggleAuditRelease,
}: {
  title: string;
  variant: "give" | "receive";
  cash: number;
  cashMax: number;
  onCashChange: (value: number) => void;
  properties: PurchasableSpace[];
  selectedProperties: string[];
  onToggleProperty: (spaceId: string) => void;
  mortgaged: Record<string, boolean>;
  cashDisabled?: boolean;
  showAuditRelease: boolean;
  heldAuditRelease: AuditReleaseFlags;
  selectedAuditRelease: AuditReleaseFlags;
  onToggleAuditRelease: (deck: CardDeck) => void;
}) {
  const isGive = variant === "give";

  return (
    <div
      className={`rounded-lg border p-2.5 ${
        isGive
          ? "border-red-700/25 bg-red-50/80"
          : "border-emerald-700/25 bg-emerald-50/80"
      }`}
    >
      <p
        className={`text-[0.65rem] font-semibold tracking-wide uppercase ${
          isGive ? "text-red-800" : "text-emerald-800"
        }`}
      >
        {title}
      </p>
      <label className="text-ink/70 mt-2 block text-xs">
        Cash
        <span className="text-ink/45">
          {" "}
          · up to ${cashMax.toLocaleString()}
        </span>
        <input
          type="number"
          inputMode="numeric"
          min={0}
          max={cashMax}
          step={1}
          value={cash}
          onChange={(event) => {
            const raw = event.target.value;
            if (raw === "") {
              onCashChange(0);
              return;
            }
            onCashChange(Number(raw));
          }}
          disabled={cashDisabled}
          className="border-ink/20 text-ink mt-1 w-full rounded border bg-white px-2 py-1 text-sm disabled:opacity-50"
        />
      </label>
      <p className="text-ink/70 mt-2.5 text-xs">Properties</p>
      <div className="mt-1 max-h-24 space-y-1 overflow-y-auto">
        {properties.length ? (
          properties.map((space) => {
            const groupColor = GROUP_COLORS[space.group];

            return (
              <label
                key={space.id}
                className="text-ink relative flex items-center gap-2 text-xs"
              >
                <input
                  type="checkbox"
                  checked={selectedProperties.includes(space.id)}
                  onChange={() => onToggleProperty(space.id)}
                  className="peer size-4 appearance-none rounded-sm border border-black/20"
                  style={{ backgroundColor: groupColor }}
                />

                {selectedProperties.includes(space.id) && (
                  <Check
                    className="pointer-events-none absolute left-0.5 text-white drop-shadow-[0_0_1px_black]"
                    size={12}
                    strokeWidth={3}
                  />
                )}

                {space.name}
                {mortgaged[space.id] ? " (M)" : ""}
              </label>
            );
          })
        ) : (
          <p className="text-ink/40 text-xs">None available</p>
        )}
      </div>
      {showAuditRelease ? (
        <div className="mt-2.5">
          <p className="text-ink/70 text-xs">Audit release</p>
          <div className="mt-1 space-y-1">
            {CARD_DECKS.map((deck) => {
              if (!heldAuditRelease[deck]) {
                return null;
              }

              return (
                <label
                  key={deck}
                  className="text-ink relative flex items-center gap-2 text-xs"
                >
                  <input
                    type="checkbox"
                    checked={selectedAuditRelease[deck]}
                    onChange={() => onToggleAuditRelease(deck)}
                    className="peer size-4 appearance-none rounded-sm border border-black/20"
                    style={{
                      backgroundColor:
                        deck === "wildcard" ? "#F97316" : "#EC4899",
                    }}
                  />

                  {selectedAuditRelease[deck] && (
                    <Check
                      className="pointer-events-none absolute left-0.5 text-white drop-shadow-[0_0_1px_black]"
                      size={12}
                      strokeWidth={3}
                    />
                  )}

                  <span>{RELEASE_LABELS[deck]}</span>
                </label>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function TradePanel({
  title,
  cash,
  properties,
  auditRelease,
  mortgaged,
  variant,
}: {
  title: string;
  cash: number;
  properties: string[];
  auditRelease: AuditReleaseFlags;
  mortgaged: Record<string, boolean>;
  variant: "give" | "receive";
}) {
  const releaseLine = formatAuditRelease(auditRelease);
  const isGive = variant === "give";
  const isEmpty = cash === 0 && properties.length === 0 && releaseLine === null;

  return (
    <div
      className={`rounded-lg border p-2.5 ${
        isGive
          ? "border-red-700/25 bg-red-50/80"
          : "border-emerald-700/25 bg-emerald-50/80"
      }`}
    >
      <p
        className={`text-[0.65rem] font-semibold tracking-wide uppercase ${
          isGive ? "text-red-800" : "text-emerald-800"
        }`}
      >
        {title}
      </p>
      {isEmpty ? (
        <p className="text-ink/40 mt-2 text-xs">Nothing</p>
      ) : (
        <ul className="text-ink/85 mt-2 flex flex-col items-center justify-center space-y-1 text-xs">
          {cash > 0 ? <li>${cash.toLocaleString()} cash</li> : null}
          {releaseLine ? <li>{releaseLine}</li> : null}
          {properties.map((id) => {
            const space = BOARD_BY_ID[id];
            const groupColor =
              space?.group && space.group in GROUP_COLORS
                ? GROUP_COLORS[space.group]
                : "#64748b";
            return (
              <li key={id} className="flex w-1/2 gap-2 whitespace-nowrap">
                <span
                  className="border-ink/20 size-4 shrink-0 rounded-sm border font-medium"
                  style={{ backgroundColor: groupColor }}
                />
                {space?.name ?? id}
                {mortgaged[id] ? " (M)" : ""}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
