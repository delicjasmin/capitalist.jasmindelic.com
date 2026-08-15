import type { CardEffect } from "@repo/shared";
import { BAILOUT_FUND_CARDS, WILDCARD_CARDS, getSpaceById } from "@repo/shared";
import type {
  BuildingLevel,
  CardDeck,
  GameState,
  PendingDebt,
} from "@repo/types";
import {
  enqueueDebts,
  finalizeTurnPhase,
  hasPendingDebt,
  tryChargeDebt,
} from "./debt";
import { sendToJail } from "./jail";
import { applyPaydayWithLoanInterest } from "./loan";
import { creditPlayer } from "./rent";
import { resolveLanding } from "./resolve";
import { getPlayerPaydaySalary } from "./salary";
import { cloneState } from "./state";

export function releaseCardIndex(deck: CardDeck): number {
  const definitions = deck === "wildcard" ? WILDCARD_CARDS : BAILOUT_FUND_CARDS;
  const index = definitions.findIndex(
    (card) => card.effect.type === "get_out_of_audit_free",
  );

  if (index < 0) {
    throw new Error(`No audit release card in ${deck} deck`);
  }

  return index;
}

export function playerHoldsRelease(
  state: GameState,
  playerId: string,
  deck: CardDeck,
): boolean {
  return state.auditReleaseHolder[deck] === playerId;
}

/** Reshuffle draw pile, excluding the release card if a player is holding it. */
function reshuffleDeckExcludingHeld(
  state: GameState,
  deck: CardDeck,
  deckSize: number,
): number[] {
  const heldIndex =
    state.auditReleaseHolder[deck] !== null ? releaseCardIndex(deck) : null;
  const available = Array.from(
    { length: deckSize },
    (_, index) => index,
  ).filter((index) => index !== heldIndex);

  for (let i = available.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [available[i], available[j]] = [available[j]!, available[i]!];
  }

  return available;
}

function takeTopCard(
  state: GameState,
  deck: CardDeck,
  currentDeck: number[],
  deckSize: number,
): { cardIndex: number; remaining: number[] } {
  const pile =
    currentDeck.length > 0
      ? currentDeck
      : reshuffleDeckExcludingHeld(state, deck, deckSize);

  if (pile.length === 0) {
    throw new Error("No cards left to draw (all get-out cards are held)");
  }

  const [cardIndex, ...remaining] = pile;
  return { cardIndex: cardIndex!, remaining };
}

function isMovementEffect(effect: CardEffect): boolean {
  return (
    effect.type === "advance_to" ||
    effect.type === "advance_to_nearest" ||
    effect.type === "go_back" ||
    effect.type === "go_to_audit"
  );
}

function countPlayerBuildings(state: GameState, playerId: string) {
  let houses = 0;
  let hotels = 0;

  for (const [spaceId, level] of Object.entries(state.buildings) as Array<
    [string, BuildingLevel]
  >) {
    if (state.ownership[spaceId] !== playerId) {
      continue;
    }

    if (level === 5) {
      hotels += 1;
    } else {
      houses += level;
    }
  }

  return { houses, hotels };
}

function findNearestRailroad(fromIndex: number): string {
  const railroads: Array<{ index: number; id: string }> = [
    { index: 5, id: "ironclad-freight" },
    { index: 15, id: "continental-cargo" },
    { index: 25, id: "harborline-shipping" },
    { index: 35, id: "skyway-express" },
  ];

  let best = railroads[0]!;
  let bestDistance = 40;

  for (const railroad of railroads) {
    const distance = (railroad.index - fromIndex + 40) % 40;

    if (distance > 0 && distance < bestDistance) {
      best = railroad;
      bestDistance = distance;
    }
  }

  return best.id;
}

function findNearestUtility(fromIndex: number): string {
  const utilities: Array<{ index: number; id: string }> = [
    { index: 12, id: "power-grid-utility" },
    { index: 28, id: "aquaflow-water" },
  ];

  let best = utilities[0]!;
  let bestDistance = 40;

  for (const utility of utilities) {
    const distance = (utility.index - fromIndex + 40) % 40;

    if (distance > 0 && distance < bestDistance) {
      best = utility;
      bestDistance = distance;
    }
  }

  return best.id;
}

function moveToSpace(
  state: GameState,
  playerId: string,
  spaceId: string,
  collectGo: boolean,
  rentMultiplier?: number,
  nowMs = Date.now(),
): GameState {
  const space = getSpaceById(spaceId);

  if (!space) {
    throw new Error(`Unknown space: ${spaceId}`);
  }

  const player = state.players.find((entry) => entry.playerId === playerId);

  if (!player) {
    throw new Error(`Player not found: ${playerId}`);
  }

  let next = cloneState(state);
  const passedGo = space.index < player.position && space.index !== 0;
  const salary =
    collectGo || passedGo ? getPlayerPaydaySalary(state, playerId) : 0;

  next.players = next.players.map((entry) =>
    entry.playerId === playerId
      ? {
          ...entry,
          position: space.index,
        }
      : entry,
  );

  if (salary > 0) {
    next = applyPaydayWithLoanInterest(next, playerId, salary);
  }

  return resolveLanding(next, playerId, { rentMultiplier, nowMs });
}

function applyCardEffect(
  state: GameState,
  playerId: string,
  effect: CardEffect,
  nowMs = Date.now(),
): GameState {
  switch (effect.type) {
    case "collect":
      return creditPlayer(state, playerId, effect.amount);

    case "pay":
      return tryChargeDebt(
        state,
        playerId,
        effect.amount,
        "card",
        null,
        "card_decision",
      );

    case "pay_per_building": {
      const { houses, hotels } = countPlayerBuildings(state, playerId);
      const amount = houses * effect.perHouse + hotels * effect.perHotel;
      return tryChargeDebt(
        state,
        playerId,
        amount,
        "card",
        null,
        "card_decision",
      );
    }

    case "collect_from_all": {
      const debts: PendingDebt[] = state.players
        .filter((player) => player.playerId !== playerId && !player.bankrupt)
        .map((player) => ({
          debtorId: player.playerId,
          creditorId: playerId,
          amount: effect.amount,
          reason: "card" as const,
        }));

      return enqueueDebts(state, debts, "card_decision");
    }

    case "pay_all": {
      const debts: PendingDebt[] = state.players
        .filter((player) => player.playerId !== playerId && !player.bankrupt)
        .map((player) => ({
          debtorId: playerId,
          creditorId: player.playerId,
          amount: effect.amount,
          reason: "player_payment" as const,
        }));

      return enqueueDebts(state, debts, "card_decision");
    }

    case "advance_to":
      return moveToSpace(
        state,
        playerId,
        effect.spaceId,
        effect.collectGo ?? false,
        undefined,
        nowMs,
      );

    case "advance_to_nearest": {
      const player = state.players.find((entry) => entry.playerId === playerId);

      if (!player) {
        throw new Error(`Player not found: ${playerId}`);
      }

      const targetId =
        effect.kind === "railroad"
          ? findNearestRailroad(player.position)
          : findNearestUtility(player.position);

      return moveToSpace(
        state,
        playerId,
        targetId,
        false,
        effect.rentMultiplier,
        nowMs,
      );
    }

    case "go_back": {
      const player = state.players.find((entry) => entry.playerId === playerId);

      if (!player) {
        throw new Error(`Player not found: ${playerId}`);
      }

      const next = cloneState(state);
      const newPosition = (player.position - effect.spaces + 40) % 40;

      next.players = next.players.map((entry) =>
        entry.playerId === playerId
          ? { ...entry, position: newPosition }
          : entry,
      );

      return resolveLanding(next, playerId, { nowMs });
    }

    case "go_to_audit": {
      let next = sendToJail(state, playerId);
      next = cloneState(next);
      next.phase = "turn_end";
      return next;
    }

    case "get_out_of_audit_free":
      return state;

    default:
      return state;
  }
}

function assignAuditRelease(
  state: GameState,
  playerId: string,
  deck: CardDeck,
): GameState {
  const next = cloneState(state);
  next.auditReleaseHolder = {
    ...next.auditReleaseHolder,
    [deck]: playerId,
  };
  return next;
}

export function returnAuditCardToDeck(
  state: GameState,
  playerId: string,
  deck: CardDeck,
): GameState {
  if (!playerHoldsRelease(state, playerId, deck)) {
    throw new Error("You do not have that audit card");
  }

  const cardIndex = releaseCardIndex(deck);
  const next = cloneState(state);
  next.auditReleaseHolder = {
    ...next.auditReleaseHolder,
    [deck]: null,
  };

  if (deck === "wildcard") {
    next.wildcardDeck = [...next.wildcardDeck, cardIndex];
  } else {
    next.bailoutFundDeck = [...next.bailoutFundDeck, cardIndex];
  }

  return next;
}

/** Return a held release card to its deck bottom without requiring a player id. */
export function returnHeldReleaseToDeck(
  state: GameState,
  deck: CardDeck,
): GameState {
  if (state.auditReleaseHolder[deck] === null) {
    return state;
  }

  const cardIndex = releaseCardIndex(deck);
  const next = cloneState(state);
  next.auditReleaseHolder = {
    ...next.auditReleaseHolder,
    [deck]: null,
  };

  if (deck === "wildcard") {
    next.wildcardDeck = [...next.wildcardDeck, cardIndex];
  } else {
    next.bailoutFundDeck = [...next.bailoutFundDeck, cardIndex];
  }

  return next;
}

export function drawAndApplyCard(
  state: GameState,
  playerId: string,
  deck: CardDeck,
): GameState {
  const definitions = deck === "wildcard" ? WILDCARD_CARDS : BAILOUT_FUND_CARDS;
  const currentDeck =
    deck === "wildcard" ? state.wildcardDeck : state.bailoutFundDeck;
  const { cardIndex, remaining } = takeTopCard(
    state,
    deck,
    currentDeck,
    definitions.length,
  );

  const card = definitions[cardIndex]!;

  let next = cloneState(state);

  if (deck === "wildcard") {
    next.wildcardDeck = remaining;
  } else {
    next.bailoutFundDeck = remaining;
  }

  if (card.effect.type === "get_out_of_audit_free") {
    next = assignAuditRelease(next, playerId, deck);
  } else if (!isMovementEffect(card.effect)) {
    // Cash / debt effects apply immediately; movement waits for Continue.
    next = applyCardEffect(next, playerId, card.effect);
  }

  next.pendingCard = {
    deck,
    cardId: card.id,
    text: card.text,
    playerId,
  };

  if (next.phase !== "debt_decision") {
    next.phase = "card_decision";
  }

  return next;
}

export function acknowledgeCard(
  state: GameState,
  nowMs = Date.now(),
): GameState {
  const pending = state.pendingCard;
  const cardPlayerId =
    pending?.playerId ??
    state.players[state.currentTurnIndex]?.playerId ??
    null;

  let next = cloneState(state);
  next.pendingCard = null;

  if (state.phase !== "card_decision") {
    return next;
  }

  if (hasPendingDebt(next)) {
    next.phase = "debt_decision";
    return next;
  }

  const card = pending
    ? getCardDefinition(pending.deck, pending.cardId)
    : undefined;

  if (card && isMovementEffect(card.effect) && cardPlayerId) {
    return applyCardEffect(next, cardPlayerId, card.effect, nowMs);
  }

  next.phase = "turn_end";
  return finalizeTurnPhase(next);
}

export function getCardDefinition(deck: CardDeck, cardId: string) {
  const definitions = deck === "wildcard" ? WILDCARD_CARDS : BAILOUT_FUND_CARDS;
  return definitions.find((card) => card.id === cardId);
}
