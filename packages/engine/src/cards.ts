import type { CardEffect } from "@repo/shared";
import {
  CHANCE_CARDS,
  COMMUNITY_CHEST_CARDS,
  createShuffledDeck,
  getSpaceById,
  GO_SALARY,
  isPurchasable,
} from "@repo/shared";
import type { BuildingLevel, GameState, PendingDebt } from "@repo/types";
import { enqueueDebts, hasPendingDebt, tryChargeDebt } from "./debt";
import { sendToJail } from "./jail";
import { creditPlayer } from "./rent";
import { finalizeTurnPhase, resolveLanding } from "./resolve";
import { cloneState } from "./state";

function drawCardIndex(deck: number[], deckSize: number): [number, number[]] {
  if (deck.length === 0) {
    return [0, createShuffledDeck(deckSize)];
  }

  const [index, ...rest] = deck;
  return [index ?? 0, rest.length === 0 ? createShuffledDeck(deckSize) : rest];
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
    { index: 5, id: "reading-railroad" },
    { index: 15, id: "pennsylvania-railroad" },
    { index: 25, id: "b-and-o-railroad" },
    { index: 35, id: "short-line" },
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
    { index: 12, id: "electric-company" },
    { index: 28, id: "water-works" },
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

  next.players = next.players.map((entry) =>
    entry.playerId === playerId
      ? {
          ...entry,
          position: space.index,
          cash: entry.cash + (collectGo || passedGo ? GO_SALARY : 0),
        }
      : entry,
  );

  return resolveLanding(next, playerId, { rentMultiplier });
}

function applyCardEffect(
  state: GameState,
  playerId: string,
  effect: CardEffect,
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
        .filter(
          (player) => player.playerId !== playerId && !player.bankrupt,
        )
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
        .filter(
          (player) => player.playerId !== playerId && !player.bankrupt,
        )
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

      return resolveLanding(next, playerId);
    }

    case "go_to_jail": {
      let next = sendToJail(state, playerId);
      next = cloneState(next);
      next.phase = "turn_end";
      return next;
    }

    case "get_out_of_jail_free":
      return state;

    default:
      return state;
  }
}

function addJailCardToInventory(
  state: GameState,
  playerId: string,
  deck: "chance" | "community",
  cardIndex: number,
): GameState {
  const next = cloneState(state);
  const cards = next.jailCards[playerId] ?? { chance: 0, community: 0 };
  next.jailCards[playerId] = {
    ...cards,
    [deck]: cards[deck] + 1,
  };

  const inventory = next.jailCardInventory[playerId] ?? {
    chance: [],
    community: [],
  };
  next.jailCardInventory[playerId] = {
    ...inventory,
    [deck]: [...inventory[deck], cardIndex],
  };

  return next;
}

export function returnJailCardToDeck(
  state: GameState,
  playerId: string,
  deck: "chance" | "community",
): GameState {
  const cards = state.jailCards[playerId];

  if (!cards || cards[deck] < 1) {
    throw new Error("You do not have that audit card");
  }

  const inventory = state.jailCardInventory[playerId] ?? {
    chance: [],
    community: [],
  };
  const deckInventory = [...inventory[deck]];
  const cardIndex = deckInventory.pop();

  if (cardIndex === undefined) {
    throw new Error("Jail card inventory missing");
  }

  let next = cloneState(state);
  next.jailCards[playerId] = { ...cards, [deck]: cards[deck] - 1 };

  if (next.jailCards[playerId]!.chance === 0 && next.jailCards[playerId]!.community === 0) {
    delete next.jailCards[playerId];
  }

  const updatedInventory = {
    ...inventory,
    [deck]: deckInventory,
  };

  if (
    updatedInventory.chance.length === 0 &&
    updatedInventory.community.length === 0
  ) {
    delete next.jailCardInventory[playerId];
  } else {
    next.jailCardInventory[playerId] = updatedInventory;
  }

  if (deck === "chance") {
    next.chanceDeck = [...next.chanceDeck, cardIndex];
  } else {
    next.communityDeck = [...next.communityDeck, cardIndex];
  }

  return next;
}

export function drawAndApplyCard(
  state: GameState,
  playerId: string,
  deck: "chance" | "community",
): GameState {
  const definitions = deck === "chance" ? CHANCE_CARDS : COMMUNITY_CHEST_CARDS;
  const [cardIndex, remainingDeck] = drawCardIndex(
    deck === "chance" ? state.chanceDeck : state.communityDeck,
    definitions.length,
  );

  const card = definitions[cardIndex]!;

  let next = cloneState(state);

  if (deck === "chance") {
    next.chanceDeck = remainingDeck;
  } else {
    next.communityDeck = remainingDeck;
  }

  if (card.effect.type === "get_out_of_jail_free") {
    next = addJailCardToInventory(next, playerId, deck, cardIndex);
  } else {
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

export function acknowledgeCard(state: GameState): GameState {
  const next = cloneState(state);
  next.pendingCard = null;

  if (next.phase !== "card_decision") {
    return next;
  }

  if (hasPendingDebt(next)) {
    next.phase = "debt_decision";
    return next;
  }

  const spaceId = next.pendingSpaceId;

  if (spaceId && !next.ownership[spaceId]) {
    const space = getSpaceById(spaceId);

    if (space && isPurchasable(space)) {
      next.phase = "buy_decision";
      return next;
    }
  }

  next.phase = "turn_end";
  return finalizeTurnPhase(next);
}

export function getCardDefinition(
  deck: "chance" | "community",
  cardId: string,
) {
  const definitions =
    deck === "chance" ? CHANCE_CARDS : COMMUNITY_CHEST_CARDS;
  return definitions.find((card) => card.id === cardId);
}
