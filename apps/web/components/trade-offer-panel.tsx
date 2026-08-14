import { BAILOUT_FUND_CARDS, BOARD_SPACES, WILDCARD_CARDS } from "@repo/shared";
import {
  AuditCardInventory,
  COLOR_GROUP_ORDER,
  EMPTY_AUDIT_CARD_COUNTS,
  GameAction,
  GameState,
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

type CardDeck = "wildcard" | "bailout_fund";

type TradeFormState = {
  offerCash: number;
  requestCash: number;
  offerProperties: string[];
  requestProperties: string[];
  offerJailCardKeys: string[];
  requestJailCardKeys: string[];
};

const EMPTY_TRADE_FORM: TradeFormState = {
  offerCash: 0,
  requestCash: 0,
  offerProperties: [],
  requestProperties: [],
  offerJailCardKeys: [],
  requestJailCardKeys: [],
};

function clampTradeCash(value: number, max: number): number {
  if (!Number.isFinite(value) || value < 0) {
    return 0;
  }

  return Math.min(Math.floor(value), Math.max(0, max));
}

function sortSpaceIdsByGroup(spaceIds: string[]): string[] {
  return [...spaceIds].sort((a, b) => {
    const spaceA = BOARD_SPACES.find((space) => space.id === a);
    const spaceB = BOARD_SPACES.find((space) => space.id === b);
    const groupA = spaceA?.group
      ? COLOR_GROUP_ORDER.indexOf(spaceA.group)
      : COLOR_GROUP_ORDER.length;
    const groupB = spaceB?.group
      ? COLOR_GROUP_ORDER.indexOf(spaceB.group)
      : COLOR_GROUP_ORDER.length;
    if (groupA !== groupB) {
      return groupA - groupB;
    }
    return (spaceA?.index ?? 0) - (spaceB?.index ?? 0);
  });
}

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

export function useTradeOfferOverlay({
  dispatchAction,
  isActionPending,
  isAnimating,
  sessionUserId,
  state,
  playerNames,
}: UseTradeOfferOverlayArgs): OverlayEntry | null {
  const [form, setForm] = useState<TradeFormState>(EMPTY_TRADE_FORM);
  const prevPendingTrade = useRef(state.pendingTrade);
  const prevTradeDraft = useRef(state.tradeDraft);

  const pendingTrade = state.pendingTrade;
  const tradeDraft = state.tradeDraft;
  const isCounterDraft = tradeDraft?.isCounter === true;
  const targetPlayerId = tradeDraft?.toPlayerId ?? null;
  const isDraftProposer = tradeDraft?.fromPlayerId === sessionUserId;
  const isCounterTarget =
    isCounterDraft && tradeDraft?.toPlayerId === sessionUserId;
  const open =
    !isAnimating &&
    (!!pendingTrade ||
      (!!tradeDraft && (isDraftProposer || isCounterTarget)));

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

    if (hadPending && !state.pendingTrade && !state.tradeDraft) {
      resetTradeForm();
      return;
    }

    if (hadDraft && !state.tradeDraft) {
      resetTradeForm();
    }
  }, [state.pendingTrade, state.tradeDraft]);

  const myProperties = sortSpaceIdsByGroup(
    Object.entries(state.ownership)
      .filter(([, ownerId]) => ownerId === sessionUserId)
      .map(([spaceId]) => spaceId)
      .filter((spaceId) => (state.buildings[spaceId] ?? 0) === 0),
  );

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
  const targetInventory = targetPlayerId
    ? state.auditCardInventory[targetPlayerId]
    : undefined;
  const myJailCardCounts = state.auditCards[sessionUserId] ?? {
    ...EMPTY_AUDIT_CARD_COUNTS,
  };
  const targetJailCardCounts = targetPlayerId
    ? (state.auditCards[targetPlayerId] ?? { ...EMPTY_AUDIT_CARD_COUNTS })
    : { ...EMPTY_AUDIT_CARD_COUNTS };
  const myTradableInventory = jailCardInventoryForTrade(
    myInventory,
    myJailCardCounts,
  );
  const targetTradableInventory = targetPlayerId
    ? jailCardInventoryForTrade(targetInventory, targetJailCardCounts)
    : undefined;
  const validOfferJailCardKeys = sanitizeJailCardKeys(
    form.offerJailCardKeys,
    myTradableInventory,
    "offer",
  );
  const validRequestJailCardKeys = sanitizeJailCardKeys(
    form.requestJailCardKeys,
    targetTradableInventory,
    "request",
  );
  const myHasJailCards =
    myJailCardCounts.wildcard > 0 || myJailCardCounts.bailout_fund > 0;
  const targetHasJailCards =
    targetJailCardCounts.wildcard > 0 || targetJailCardCounts.bailout_fund > 0;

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

  function seedFormFromPending(trade: TradeOffer) {
    const isRecipient = trade.toPlayerId === sessionUserId;
    const give = isRecipient
      ? {
          cash: trade.toCash,
          properties: trade.toProperties,
          cards: trade.toAuditCards,
        }
      : {
          cash: trade.fromCash,
          properties: trade.fromProperties,
          cards: trade.fromAuditCards,
        };
    const receive = isRecipient
      ? {
          cash: trade.fromCash,
          properties: trade.fromProperties,
          cards: trade.fromAuditCards,
        }
      : {
          cash: trade.toCash,
          properties: trade.toProperties,
          cards: trade.toAuditCards,
        };
    const partnerId = isRecipient ? trade.fromPlayerId : trade.toPlayerId;
    const partnerInventory = jailCardInventoryForTrade(
      state.auditCardInventory[partnerId],
      state.auditCards[partnerId] ?? { ...EMPTY_AUDIT_CARD_COUNTS },
    );

    setForm({
      offerCash: give.cash,
      requestCash: receive.cash,
      offerProperties: [...give.properties],
      requestProperties: [...receive.properties],
      offerJailCardKeys: jailCardKeysFromCounts(
        "offer",
        give.cards,
        myTradableInventory,
      ),
      requestJailCardKeys: jailCardKeysFromCounts(
        "request",
        receive.cards,
        partnerInventory,
      ),
    });
  }

  const targetProperties = targetPlayerId
    ? sortSpaceIdsByGroup(
        Object.entries(state.ownership)
          .filter(
            ([spaceId, ownerId]) =>
              ownerId === targetPlayerId &&
              (state.buildings[spaceId] ?? 0) === 0,
          )
          .map(([spaceId]) => spaceId),
      )
    : [];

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
              cards={myGive.cards}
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
              cards={myReceive.cards}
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
  const partnerMortgageCost = mortgageAssumeCost(selectedOfferProperties);
  const myMortgageCost = mortgageAssumeCost(selectedRequestProperties);
  const composeBlockReason = !targetPlayerId
    ? null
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
          disabled={
            isActionPending || !targetPlayerId || !!composeBlockReason
          }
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
              offerAuditCards: jailCardsToCountsFromInventory(
                form.offerJailCardKeys,
                myTradableInventory,
                "offer",
              ),
              requestAuditCards: jailCardsToCountsFromInventory(
                form.requestJailCardKeys,
                targetTradableInventory,
                "request",
              ),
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
            showJailCards={myHasJailCards}
            jailInventory={myTradableInventory}
            jailPrefix="offer"
            selectedJailKeys={validOfferJailCardKeys}
            onToggleJail={(key) => {
              setForm((prev) => {
                const valid = sanitizeJailCardKeys(
                  prev.offerJailCardKeys,
                  myTradableInventory,
                  "offer",
                );
                return {
                  ...prev,
                  offerJailCardKeys: valid.includes(key)
                    ? valid.filter((entry) => entry !== key)
                    : [...valid, key],
                };
              });
            }}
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
            showJailCards={!!targetPlayerId && targetHasJailCards}
            jailInventory={targetTradableInventory}
            jailPrefix="request"
            selectedJailKeys={validRequestJailCardKeys}
            onToggleJail={(key) => {
              setForm((prev) => {
                const valid = sanitizeJailCardKeys(
                  prev.requestJailCardKeys,
                  targetTradableInventory,
                  "request",
                );
                return {
                  ...prev,
                  requestJailCardKeys: valid.includes(key)
                    ? valid.filter((entry) => entry !== key)
                    : [...valid, key],
                };
              });
            }}
          />
        </div>
        {composeBlockReason ? (
          <p className="text-red-800/80 mt-2 text-xs">{composeBlockReason}</p>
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
  showJailCards,
  jailInventory,
  jailPrefix,
  selectedJailKeys,
  onToggleJail,
}: {
  title: string;
  variant: "give" | "receive";
  cash: number;
  cashMax: number;
  onCashChange: (value: number) => void;
  properties: string[];
  selectedProperties: string[];
  onToggleProperty: (spaceId: string) => void;
  mortgaged: Record<string, boolean>;
  cashDisabled?: boolean;
  showJailCards: boolean;
  jailInventory: AuditCardInventory | undefined;
  jailPrefix: string;
  selectedJailKeys: string[];
  onToggleJail: (key: string) => void;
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
        <span className="text-ink/45"> · up to ${cashMax.toLocaleString()}</span>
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
          properties.map((spaceId) => {
            const space = BOARD_SPACES.find((s) => s.id === spaceId);
            const groupColor =
              space?.group && space.group in GROUP_COLORS
                ? GROUP_COLORS[space.group]
                : "#64748b";

            return (
              <label
                key={`${jailPrefix}-${spaceId}`}
                className="text-ink relative flex items-center gap-2 text-xs"
              >
                <input
                  type="checkbox"
                  checked={selectedProperties.includes(spaceId)}
                  onChange={() => onToggleProperty(spaceId)}
                  className="peer size-4 appearance-none rounded-sm border border-black/20"
                  style={{ backgroundColor: groupColor }}
                />

                {selectedProperties.includes(spaceId) && (
                  <Check
                    className="pointer-events-none absolute left-0.5 text-white drop-shadow-[0_0_1px_black]"
                    size={12}
                    strokeWidth={3}
                  />
                )}

                {space?.name ?? spaceId}
                {mortgaged[spaceId] ? " (M)" : ""}
              </label>
            );
          })
        ) : (
          <p className="text-ink/40 text-xs">None available</p>
        )}
      </div>
      {showJailCards ? (
        <div className="mt-2.5">
          <p className="text-ink/70 text-xs">Audit cards</p>
          <JailCardCheckboxList
            inventory={jailInventory}
            prefix={jailPrefix}
            selectedKeys={selectedJailKeys}
            onToggle={onToggleJail}
          />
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

function TradePanel({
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
  const isGive = variant === "give";
  const isEmpty = cash === 0 && properties.length === 0 && cardLine === null;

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
          {cardLine ? <li>{cardLine}</li> : null}
          {properties.map((id) => {
            const space = BOARD_SPACES.find((s) => s.id === id);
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

function jailCardKeysFromCounts(
  prefix: string,
  counts: { wildcard: number; bailout_fund: number },
  inventory: AuditCardInventory | undefined,
): string[] {
  if (!inventory) {
    return [];
  }

  const keys: string[] = [];
  const decks: CardDeck[] = ["wildcard", "bailout_fund"];

  for (const deck of decks) {
    const slots = inventory[deck] ?? [];
    const count = Math.min(counts[deck], slots.length);
    const start = slots.length - count;
    for (let slot = start; slot < slots.length; slot++) {
      keys.push(jailCardKey(prefix, deck, slot));
    }
  }

  return keys;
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
            <p className="text-ink/55 text-[0.65rem] font-semibold tracking-wide uppercase">
              {DECK_LABELS[deck]}
            </p>
            <div className="mt-0.5 space-y-1">
              {slots.map((cardIndex, slot) => {
                const key = jailCardKey(prefix, deck, slot);
                return (
                  <label
                    key={key}
                    className="text-ink flex items-center gap-2 text-xs"
                  >
                    <input
                      type="checkbox"
                      className="mt-0.5 size-4"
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
