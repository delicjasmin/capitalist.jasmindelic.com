import { BOARD_SPACES } from "@repo/shared";
import type { GameState } from "@repo/types";

export interface HistoryEntry {
  id: string;
  text: string;
  at: number;
}

const MAX_HISTORY = 50;

export interface HistorySnapshot {
  phase: GameState["phase"] | null;
  ownership: Record<string, string>;
  cash: Record<string, number>;
  vaultPot: number;
  pendingCardId: string | null;
  auctionActive: boolean;
  auctionSpaceId: string | null;
  turnNumber: number | null;
  currentTurnPlayerId: string | null;
  buildingsTotal: number;
}

export function snapshotForHistory(state: GameState): HistorySnapshot {
  const cash: Record<string, number> = {};
  for (const player of state.players) {
    cash[player.playerId] = player.cash;
  }

  return {
    phase: state.phase,
    ownership: { ...state.ownership },
    cash,
    vaultPot: state.vaultPot,
    pendingCardId: state.pendingCard?.cardId ?? null,
    auctionActive: !!state.auction,
    auctionSpaceId: state.auction?.spaceId ?? null,
    turnNumber: state.turnNumber,
    currentTurnPlayerId:
      state.players[state.currentTurnIndex]?.playerId ?? null,
    buildingsTotal: Object.values(state.buildings).reduce(
      (sum: number, level) => sum + level,
      0,
    ),
  };
}

function nameOf(
  playerId: string | null | undefined,
  playerNames: Map<string, string>,
): string {
  if (!playerId) {
    return "Someone";
  }
  return playerNames.get(playerId) ?? "Player";
}

function spaceName(spaceId: string): string {
  return BOARD_SPACES.find((space) => space.id === spaceId)?.name ?? spaceId;
}

/**
 * Diff consecutive snapshots into human-readable history lines.
 */
export function historyEntriesFromDiff(
  prev: HistorySnapshot,
  next: GameState,
  playerNames: Map<string, string>,
  seq: number,
): HistoryEntry[] {
  const entries: HistoryEntry[] = [];
  const now = Date.now();
  const push = (text: string) => {
    entries.push({ id: `hist-${seq}-${entries.length}-${now}`, text, at: now });
  };

  const currentTurnId =
    next.players[next.currentTurnIndex]?.playerId ?? null;

  // Property acquisitions
  for (const [spaceId, ownerId] of Object.entries(next.ownership)) {
    if (prev.ownership[spaceId] !== ownerId) {
      const viaAuction =
        prev.auctionActive &&
        !next.auction &&
        prev.auctionSpaceId === spaceId;
      push(
        viaAuction
          ? `${nameOf(ownerId, playerNames)} won ${spaceName(spaceId)} at auction`
          : `${nameOf(ownerId, playerNames)} bought ${spaceName(spaceId)}`,
      );
    }
  }

  // Card draw
  if (
    next.pendingCard &&
    next.pendingCard.cardId !== prev.pendingCardId
  ) {
    const deck =
      next.pendingCard.deck === "wildcard" ? "Wildcard" : "Bailout Fund";
    push(
      `${nameOf(next.pendingCard.playerId, playerNames)} drew a ${deck}: ${next.pendingCard.text}`,
    );
  }

  // Auction start
  if (next.auction && !prev.auctionActive) {
    push(`Auction started for ${spaceName(next.auction.spaceId)}`);
  }

  // Rent / peer payments
  const cashDeltas: { playerId: string; delta: number }[] = [];
  for (const player of next.players) {
    const before = prev.cash[player.playerId];
    if (before === undefined) {
      continue;
    }
    const delta = player.cash - before;
    if (delta !== 0) {
      cashDeltas.push({ playerId: player.playerId, delta });
    }
  }

  const losers = cashDeltas.filter((d) => d.delta < 0);
  const gainers = cashDeltas.filter((d) => d.delta > 0);
  const vaultDelta = next.vaultPot - prev.vaultPot;
  const buildingsChanged =
    Object.values(next.buildings).reduce((s: number, l) => s + l, 0) !==
    prev.buildingsTotal;

  if (!buildingsChanged) {
    if (gainers.length === 1 && losers.length >= 2) {
      const gainer = gainers[0]!;
      push(
        `${losers.length} players paid $${Math.abs(losers[0]!.delta)} each to ${nameOf(gainer.playerId, playerNames)}`,
      );
    } else if (losers.length === 1 && gainers.length === 1) {
      const loser = losers[0]!;
      const gainer = gainers[0]!;
      if (loser.delta === -gainer.delta) {
        push(
          `${nameOf(loser.playerId, playerNames)} paid $${gainer.delta} to ${nameOf(gainer.playerId, playerNames)}`,
        );
      }
    } else if (losers.length === 1 && gainers.length === 0 && vaultDelta > 0) {
      push(
        `${nameOf(losers[0]!.playerId, playerNames)} paid $${-losers[0]!.delta} to the bank`,
      );
    } else if (
      losers.length === 0 &&
      gainers.length === 1 &&
      vaultDelta < 0
    ) {
      push(
        `${nameOf(gainers[0]!.playerId, playerNames)} collected $${gainers[0]!.delta} from the bank`,
      );
    }
  }

  if (
    prev.currentTurnPlayerId !== currentTurnId &&
    currentTurnId &&
    (next.phase === "roll" || next.phase === "jail_decision")
  ) {
    push(`${nameOf(currentTurnId, playerNames)}'s turn`);
  }

  return entries;
}

export function appendHistory(
  existing: HistoryEntry[],
  additions: HistoryEntry[],
  max = MAX_HISTORY,
): HistoryEntry[] {
  if (additions.length === 0) {
    return existing;
  }
  return [...existing, ...additions].slice(-max);
}
