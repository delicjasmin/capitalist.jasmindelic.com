import {
  getDeedById,
  isStreetGroup,
  mortgageAssumeInterest,
  mortgageValue,
  PROPERTY_GROUPS,
} from "@repo/shared";
import type { GameState, PropertyGroup, TradeOffer } from "@repo/types";

export function deedListPrice(spaceId: string): number {
  return getDeedById(spaceId)?.price ?? 0;
}

/** List price, or the equity left after a mortgage plus the interest to receive it. */
export function deedTradeValue(state: GameState, spaceId: string): number {
  const price = deedListPrice(spaceId);
  if (!state.mortgaged[spaceId]) {
    return price;
  }
  return Math.max(
    0,
    price - mortgageValue(price) - mortgageAssumeInterest(price),
  );
}

export function tradeNetValueFor(
  state: GameState,
  offer: TradeOffer,
  perspectivePlayerId: string,
): number {
  const incoming =
    perspectivePlayerId === offer.toPlayerId
      ? {
          cash: offer.fromCash,
          props: offer.fromProperties,
        }
      : {
          cash: offer.toCash,
          props: offer.toProperties,
        };
  const outgoing =
    perspectivePlayerId === offer.toPlayerId
      ? {
          cash: offer.toCash,
          props: offer.toProperties,
        }
      : {
          cash: offer.fromCash,
          props: offer.fromProperties,
        };

  const inValue =
    incoming.cash +
    incoming.props.reduce((sum, id) => sum + deedTradeValue(state, id), 0);
  const outValue =
    outgoing.cash +
    outgoing.props.reduce((sum, id) => sum + deedTradeValue(state, id), 0);

  return inValue - outValue;
}

/** Cash a seller wants for a street that would complete the buyer's set. */
export function cashAskForMonopolyDeed(
  state: GameState,
  sellerId: string,
  spaceId: string,
): number {
  const price = deedTradeValue(state, spaceId);
  const seller = state.players.find((player) => player.playerId === sellerId);
  const cash = seller?.cash ?? 0;
  let multiplier = 1.35;
  if (sellerId in state.jail || cash < 120) {
    multiplier = 1.1;
  } else if (cash < 280) {
    multiplier = 1.2;
  } else if (cash > 800) {
    multiplier = 1.5;
  }
  return Math.max(50, Math.round(price * multiplier));
}

/** True if `playerId` owns every other street in this deed's color set. */
export function deedCompletesSetFor(
  state: GameState,
  playerId: string,
  spaceId: string,
): boolean {
  const space = getDeedById(spaceId);
  if (!space || !isStreetGroup(space.group)) {
    return false;
  }
  const def = PROPERTY_GROUPS[space.group];
  if (def.kind !== "property") {
    return false;
  }
  if (state.ownership[spaceId] === playerId) {
    return false;
  }
  const owned = def.spaceIds.filter((id) => state.ownership[id] === playerId);
  return owned.length === def.spaceIds.length - 1;
}

/**
 * Whether `actorId` should take this offer.
 * Selling the deed that completes someone else's set requires a cash premium.
 * Completing your own set is worth a modest overpay. Other trades need a
 * clearly positive balance. Mortgaged deeds are worth less than list price.
 */
export function shouldAcceptTrade(
  state: GameState,
  offer: TradeOffer,
  actorId: string,
): boolean {
  const net = tradeNetValueFor(state, offer, actorId);
  const completesMine = tradeCompletesSetFor(state, offer, actorId);
  const otherId =
    actorId === offer.toPlayerId ? offer.fromPlayerId : offer.toPlayerId;
  const given =
    actorId === offer.toPlayerId ? offer.toProperties : offer.fromProperties;
  const cashIn = actorId === offer.toPlayerId ? offer.fromCash : offer.toCash;
  const cashOut = actorId === offer.toPlayerId ? offer.toCash : offer.fromCash;

  let monopolyAsk = 0;
  for (const spaceId of given) {
    if (deedCompletesSetFor(state, otherId, spaceId)) {
      monopolyAsk = Math.max(
        monopolyAsk,
        cashAskForMonopolyDeed(state, actorId, spaceId),
      );
    }
  }

  if (monopolyAsk > 0 && !completesMine) {
    return cashIn - cashOut >= monopolyAsk;
  }

  if (completesMine) {
    return net >= -60;
  }

  return net >= 40;
}

/** True if accepting would complete a street color set for the player. */
export function tradeCompletesSetFor(
  state: GameState,
  offer: TradeOffer,
  playerId: string,
): boolean {
  if (offer.toPlayerId !== playerId) {
    return false;
  }

  const received = new Set(offer.fromProperties);
  for (const [group, def] of Object.entries(PROPERTY_GROUPS) as Array<
    [PropertyGroup, (typeof PROPERTY_GROUPS)[PropertyGroup]]
  >) {
    if (!isStreetGroup(group) || def.kind !== "property") {
      continue;
    }
    const owned = def.spaceIds.filter(
      (id) => state.ownership[id] === playerId || received.has(id),
    );
    if (
      owned.length === def.spaceIds.length &&
      def.spaceIds.some((id) => received.has(id))
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Find a missing street that completes a set for `actorId`, held by another
 * solvent player, with no buildings on either side's traded deed.
 */
export function findMonopolyCompletionTarget(
  state: GameState,
  actorId: string,
): { targetPlayerId: string; spaceId: string; price: number } | null {
  for (const [group, def] of Object.entries(PROPERTY_GROUPS) as Array<
    [PropertyGroup, (typeof PROPERTY_GROUPS)[PropertyGroup]]
  >) {
    if (!isStreetGroup(group) || def.kind !== "property") {
      continue;
    }

    const mine = def.spaceIds.filter((id) => state.ownership[id] === actorId);
    if (mine.length !== def.spaceIds.length - 1) {
      continue;
    }

    const missing = def.spaceIds.find((id) => state.ownership[id] !== actorId);
    if (!missing) {
      continue;
    }

    const ownerId = state.ownership[missing];
    if (!ownerId || ownerId === actorId) {
      continue;
    }

    const owner = state.players.find((p) => p.playerId === ownerId);
    if (!owner || owner.bankrupt) {
      continue;
    }

    if ((state.buildings[missing] ?? 0) > 0) {
      continue;
    }

    const price = deedListPrice(missing);
    if (price <= 0) {
      continue;
    }

    return { targetPlayerId: ownerId, spaceId: missing, price };
  }

  return null;
}
