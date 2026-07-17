export type MoneyEndpoint =
  | { kind: "player"; playerId: string }
  | { kind: "bank" };

export interface CoinFlightPlan {
  id: string;
  from: MoneyEndpoint;
  to: MoneyEndpoint;
  amount: number;
  /** Delay before this flight starts (stagger simultaneous payments). */
  delayMs: number;
  /** Lateral arc bias so stacked flights don't share one path. */
  arcOffset: number;
}

const DEFAULT_STAGGER_MS = 180;

/** Monotonic id so flights from separate plan() calls never collide in the UI. */
let nextFlightId = 0;

/**
 * Plan coin flights from cash/vault deltas.
 * Simultaneous payers to one receiver get staggered delays and arc offsets.
 * Metaphor: payer coin-stack → receiver name (endpoints chosen in the UI).
 */
export function planCoinFlights(
  prevCash: Record<string, number>,
  nextCash: Record<string, number>,
  prevVault: number,
  nextVault: number,
  options?: { staggerMs?: number },
): CoinFlightPlan[] {
  const staggerMs = options?.staggerMs ?? DEFAULT_STAGGER_MS;
  const vaultDelta = nextVault - prevVault;

  const deltas: { playerId: string; delta: number }[] = [];
  const playerIds = new Set([
    ...Object.keys(prevCash),
    ...Object.keys(nextCash),
  ]);

  for (const playerId of playerIds) {
    const before = prevCash[playerId] ?? 0;
    const after = nextCash[playerId] ?? 0;
    const delta = after - before;
    if (delta !== 0) {
      deltas.push({ playerId, delta });
    }
  }

  const losers = deltas
    .filter((entry) => entry.delta < 0)
    .map((entry) => ({ playerId: entry.playerId, amount: -entry.delta }))
    .sort((a, b) => a.playerId.localeCompare(b.playerId));
  const gainers = deltas
    .filter((entry) => entry.delta > 0)
    .map((entry) => ({ playerId: entry.playerId, amount: entry.delta }))
    .sort((a, b) => a.playerId.localeCompare(b.playerId));

  const flights: CoinFlightPlan[] = [];

  const pushFlight = (
    from: MoneyEndpoint,
    to: MoneyEndpoint,
    amount: number,
    index: number,
  ) => {
    flights.push({
      id: `flight-${nextFlightId++}-${endpointKey(from)}-${endpointKey(to)}`,
      from,
      to,
      amount,
      delayMs: index * staggerMs,
      arcOffset: (index % 5) - 2,
    });
  };

  // Many losers → one gainer (card “everyone pays”)
  if (gainers.length === 1 && losers.length >= 1) {
    const gainer = gainers[0]!;
    let remaining = gainer.amount;
    let index = 0;

    for (const loser of losers) {
      const amount = Math.min(loser.amount, remaining);
      if (amount <= 0) {
        continue;
      }
      pushFlight(
        { kind: "player", playerId: loser.playerId },
        { kind: "player", playerId: gainer.playerId },
        amount,
        index++,
      );
      remaining -= amount;
    }

    if (remaining > 0 && vaultDelta < 0) {
      pushFlight(
        { kind: "bank" },
        { kind: "player", playerId: gainer.playerId },
        Math.min(remaining, -vaultDelta),
        index,
      );
    }

    return flights;
  }

  // One loser → many / vault / bank purchase
  if (losers.length === 1 && gainers.length <= 1) {
    const loser = losers[0]!;
    let remaining = loser.amount;
    let index = 0;

    for (const gainer of gainers) {
      const amount = Math.min(gainer.amount, remaining);
      if (amount <= 0) {
        continue;
      }
      pushFlight(
        { kind: "player", playerId: loser.playerId },
        { kind: "player", playerId: gainer.playerId },
        amount,
        index++,
      );
      remaining -= amount;
    }

    if (remaining > 0 && vaultDelta > 0) {
      pushFlight(
        { kind: "player", playerId: loser.playerId },
        { kind: "bank" },
        Math.min(remaining, vaultDelta),
        index++,
      );
      remaining -= Math.min(remaining, vaultDelta);
    }

    // Buy property / bank sink with no vault change
    if (remaining > 0 && gainers.length === 0 && vaultDelta <= 0) {
      pushFlight(
        { kind: "player", playerId: loser.playerId },
        { kind: "bank" },
        remaining,
        index,
      );
    }

    return flights;
  }

  // Bank pays one player (collect / jackpot already partially covered)
  if (losers.length === 0 && gainers.length === 1 && vaultDelta <= 0) {
    const gainer = gainers[0]!;
    pushFlight(
      { kind: "bank" },
      { kind: "player", playerId: gainer.playerId },
      gainer.amount,
      0,
    );
    return flights;
  }

  // Fallback: pair leftover losers/gainers greedily + vault
  let index = 0;
  const looseLosers = [...losers];
  const looseGainers = [...gainers];

  while (looseLosers.length && looseGainers.length) {
    const loser = looseLosers[0]!;
    const gainer = looseGainers[0]!;
    const amount = Math.min(loser.amount, gainer.amount);
    pushFlight(
      { kind: "player", playerId: loser.playerId },
      { kind: "player", playerId: gainer.playerId },
      amount,
      index++,
    );
    loser.amount -= amount;
    gainer.amount -= amount;
    if (loser.amount <= 0) {
      looseLosers.shift();
    }
    if (gainer.amount <= 0) {
      looseGainers.shift();
    }
  }

  for (const loser of looseLosers) {
    if (loser.amount > 0) {
      pushFlight(
        { kind: "player", playerId: loser.playerId },
        { kind: "bank" },
        loser.amount,
        index++,
      );
    }
  }

  for (const gainer of looseGainers) {
    if (gainer.amount > 0) {
      pushFlight(
        { kind: "bank" },
        { kind: "player", playerId: gainer.playerId },
        gainer.amount,
        index++,
      );
    }
  }

  return flights;
}

function endpointKey(endpoint: MoneyEndpoint): string {
  return endpoint.kind === "bank" ? "bank" : endpoint.playerId;
}

export function moneyAnchorId(endpoint: MoneyEndpoint): string {
  if (endpoint.kind === "bank") {
    return "money-anchor-bank";
  }
  return `money-anchor-${endpoint.playerId}`;
}

export function moneyNameAnchorId(endpoint: MoneyEndpoint): string {
  if (endpoint.kind === "bank") {
    return "money-name-bank";
  }
  return `money-name-${endpoint.playerId}`;
}
