import {
  AUDIT_OFFICE_INDEX,
  BOARD_SPACES,
  JAIL_FINE,
  loanInterestDue,
  paydaySalary,
} from "@repo/shared";
import type {
  BuildingLevel,
  GameEvent,
  GameState,
  GoRaceBet,
} from "@repo/types";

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
  positions: Record<string, number>;
  jailed: Record<string, boolean>;
  bankrupt: Record<string, boolean>;
  salaryRaisePercent: Record<string, number>;
  negotiationSuccess: boolean | null;
  loans: Record<string, number>;
  vaultPot: number;
  pendingCardId: string | null;
  pendingSpaceId: string | null;
  auctionActive: boolean;
  auctionSpaceId: string | null;
  auctionHighBid: number;
  auctionHighBidderId: string | null;
  turnNumber: number | null;
  currentTurnPlayerId: string | null;
  buildings: Record<string, BuildingLevel>;
  mortgaged: Record<string, boolean>;
  eventSeq: number;
  lastDiceRoll: [number, number] | null;
  goRaceBets: Record<string, GoRaceBet | "passed">;
  pendingTradeFrom: string | null;
  pendingTradeTo: string | null;
  tradeDraftFrom: string | null;
  tradeDraftIsCounter: boolean;
  taxBribeCaught: boolean | null;
  winnerId: string | null;
}

export function snapshotForHistory(state: GameState): HistorySnapshot {
  const cash: Record<string, number> = {};
  const positions: Record<string, number> = {};
  const jailed: Record<string, boolean> = {};
  const bankrupt: Record<string, boolean> = {};
  const salaryRaisePercent: Record<string, number> = {};
  const loans: Record<string, number> = {};
  for (const player of state.players) {
    cash[player.playerId] = player.cash;
    positions[player.playerId] = player.position;
    jailed[player.playerId] = player.playerId in state.jail;
    bankrupt[player.playerId] = player.bankrupt;
    salaryRaisePercent[player.playerId] = player.salaryRaisePercent ?? 0;
    loans[player.playerId] = state.loans[player.playerId] ?? 0;
  }

  return {
    phase: state.phase,
    ownership: { ...state.ownership },
    cash,
    positions,
    jailed,
    bankrupt,
    salaryRaisePercent,
    negotiationSuccess: state.salaryNegotiation?.success ?? null,
    loans,
    vaultPot: state.vaultPot,
    pendingCardId: state.pendingCard?.cardId ?? null,
    pendingSpaceId: state.pendingSpaceId,
    auctionActive: !!state.auction,
    auctionSpaceId: state.auction?.spaceId ?? null,
    auctionHighBid: state.auction?.highBid ?? 0,
    auctionHighBidderId: state.auction?.highBidderId ?? null,
    turnNumber: state.turnNumber,
    currentTurnPlayerId:
      state.players[state.currentTurnIndex]?.playerId ?? null,
    buildings: { ...state.buildings },
    mortgaged: { ...state.mortgaged },
    eventSeq: state.eventSeq ?? 0,
    lastDiceRoll: state.lastDiceRoll ? [...state.lastDiceRoll] : null,
    goRaceBets: { ...(state.goRace?.bets ?? {}) },
    pendingTradeFrom: state.pendingTrade?.fromPlayerId ?? null,
    pendingTradeTo: state.pendingTrade?.toPlayerId ?? null,
    tradeDraftFrom: state.tradeDraft?.fromPlayerId ?? null,
    tradeDraftIsCounter: state.tradeDraft?.isCounter === true,
    taxBribeCaught: state.taxBribe?.caught ?? null,
    winnerId: state.winnerId,
  };
}

/**
 * Detect PAYDAY salary from position wrap (dice or card advance).
 * Excludes jail teleports and the go-back-3 card when cash shows no salary.
 */
export function didCollectGoSalary(
  prevPos: number,
  nextPos: number,
  cashDelta: number,
  sentToJail: boolean,
): boolean {
  if (sentToJail || prevPos === nextPos) {
    return false;
  }

  if (nextPos === 0) {
    return true;
  }

  if (nextPos < prevPos) {
    const reverseSteps = prevPos - nextPos;
    if (reverseSteps === 3 && cashDelta <= 0) {
      return false;
    }
    return true;
  }

  return false;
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

function spaceAtPosition(state: GameState, playerId: string) {
  const player = state.players.find((entry) => entry.playerId === playerId);
  if (!player) {
    return null;
  }
  return BOARD_SPACES[player.position] ?? null;
}

function wasSentToJail(
  prev: HistorySnapshot,
  next: GameState,
  playerId: string,
): boolean {
  const player = next.players.find((entry) => entry.playerId === playerId);
  if (!player) {
    return false;
  }
  return (
    !(prev.jailed[playerId] ?? false) &&
    playerId in next.jail &&
    player.position === AUDIT_OFFICE_INDEX
  );
}

function raceColorLabel(color: string): string {
  return color.charAt(0).toUpperCase() + color.slice(1);
}

function buildingLabel(level: BuildingLevel): string {
  return level === 5 ? "hotel" : "house";
}

function logGameEvent(
  event: GameEvent,
  playerNames: Map<string, string>,
  push: (text: string) => void,
): void {
  switch (event.type) {
    case "vault_robbery": {
      if (event.amount && event.amount > 0) {
        push(
          `${nameOf(event.playerId, playerNames)} was robbed of $${event.amount} at The Vault`,
        );
      }
      break;
    }
    case "tax_bribe": {
      if (event.caught === false) {
        push(
          `${nameOf(event.playerId, playerNames)}'s bribe was accepted ($${event.amount ?? 0})`,
        );
      } else if (event.caught === true) {
        push(
          `${nameOf(event.playerId, playerNames)} was caught evading tax — sent to the Audit Office ($${event.amount ?? 0})`,
        );
      }
      break;
    }
    case "go_race_started":
      push("GO Grand Prix started");
      break;
    case "go_race_finished": {
      const winner = event.winnerColor
        ? raceColorLabel(event.winnerColor)
        : "Unknown";
      push(`${winner} won the GO Grand Prix`);
      if (event.raceBets) {
        for (const [playerId, bet] of Object.entries(event.raceBets)) {
          if (bet === "passed") {
            push(
              `${nameOf(playerId, playerNames)} passed on GO Grand Prix betting`,
            );
            continue;
          }
          if (bet.color === event.winnerColor) {
            push(
              `${nameOf(playerId, playerNames)} won $${bet.amount} on GO Grand Prix (bet on ${raceColorLabel(bet.color)})`,
            );
          } else {
            push(
              `${nameOf(playerId, playerNames)} lost $${bet.amount} on GO Grand Prix (bet on ${raceColorLabel(bet.color)})`,
            );
          }
        }
      }
      break;
    }
  }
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

  const currentTurnId = next.players[next.currentTurnIndex]?.playerId ?? null;
  const action = next.lastActionType;
  const tradeJustCleared = !!prev.pendingTradeFrom && !next.pendingTrade;
  const tradeJustCompleted =
    tradeJustCleared && action === "accept_trade";
  const bankruptThisUpdate = next.players.some(
    (player) =>
      player.bankrupt && !(prev.bankrupt[player.playerId] ?? false),
  );
  const cardJustDrawn =
    !!next.pendingCard && next.pendingCard.cardId !== prev.pendingCardId;
  const cardPlayerId = next.pendingCard?.playerId ?? null;

  // 1. Dice rolls
  if (
    next.lastDiceRoll &&
    (prev.lastDiceRoll?.[0] !== next.lastDiceRoll[0] ||
      prev.lastDiceRoll?.[1] !== next.lastDiceRoll[1])
  ) {
    const rollerId = currentTurnId;
    if (rollerId) {
      const [d1, d2] = next.lastDiceRoll;
      const total = d1 + d2;
      const doubles = d1 === d2;
      if (
        doubles &&
        wasSentToJail(prev, next, rollerId) &&
        !(prev.jailed[rollerId] ?? false)
      ) {
        push(
          `${nameOf(rollerId, playerNames)} rolled doubles (${total}, 3rd time) and was sent to the Audit Office`,
        );
      } else {
        push(
          `${nameOf(rollerId, playerNames)} rolled ${total}${doubles ? " (doubles)" : ""}`,
        );
      }
    }
  }

  // 2. PAYDAY salary (during movement, before landing)
  for (const player of next.players) {
    const prevPos = prev.positions[player.playerId];
    if (prevPos === undefined) {
      continue;
    }
    const beforeCash = prev.cash[player.playerId] ?? player.cash;
    const cashDelta = player.cash - beforeCash;
    const sentToJail = wasSentToJail(prev, next, player.playerId);

    if (didCollectGoSalary(prevPos, player.position, cashDelta, sentToJail)) {
      const salary = paydaySalary(player.salaryRaisePercent ?? 0);
      const interest = loanInterestDue(prev.loans?.[player.playerId] ?? 0);
      if (interest > 0) {
        push(
          `${nameOf(player.playerId, playerNames)} passed PAYDAY (+$${salary - interest} after $${interest} loan interest)`,
        );
      } else {
        push(
          `${nameOf(player.playerId, playerNames)} passed PAYDAY and collected $${salary}`,
        );
      }
    }
  }

  // 3. Landing and/or card draw (merged when both happen in one transition)
  const landedPlayerIds = new Set<string>();
  for (const player of next.players) {
    const prevPos = prev.positions[player.playerId];
    if (prevPos === undefined || prevPos === player.position) {
      continue;
    }
    if (wasSentToJail(prev, next, player.playerId)) {
      continue;
    }
    landedPlayerIds.add(player.playerId);
  }

  if (cardJustDrawn && next.pendingCard) {
    const deck =
      next.pendingCard.deck === "wildcard" ? "Wildcard" : "Bailout Fund";
    const drawerId = cardPlayerId;
    const drawer = drawerId
      ? next.players.find((player) => player.playerId === drawerId)
      : null;
    const landedWithCard =
      !!drawerId &&
      landedPlayerIds.has(drawerId) &&
      !!drawer &&
      BOARD_SPACES[drawer.position];

    if (landedWithCard && drawer) {
      const space = BOARD_SPACES[drawer.position]!;
      push(
        `${nameOf(drawerId, playerNames)} landed on ${space.name} and drew a ${deck}: ${next.pendingCard.text}`,
      );
      landedPlayerIds.delete(drawerId);
    } else {
      push(
        `${nameOf(drawerId, playerNames)} drew a ${deck}: ${next.pendingCard.text}`,
      );
    }
  }

  for (const playerId of landedPlayerIds) {
    const player = next.players.find((entry) => entry.playerId === playerId);
    if (!player) {
      continue;
    }
    const space = BOARD_SPACES[player.position];
    if (space) {
      push(`${nameOf(playerId, playerNames)} landed on ${space.name}`);
    }
  }

  // 4. GO race bets (before race-started event so the final bet isn't after "started")
  for (const [playerId, bet] of Object.entries(next.goRace?.bets ?? {})) {
    if (playerId in prev.goRaceBets) {
      continue;
    }
    if (bet === "passed") {
      push(`${nameOf(playerId, playerNames)} passed on GO Grand Prix betting`);
    } else {
      push(
        `${nameOf(playerId, playerNames)} bet $${bet.amount} on ${raceColorLabel(bet.color)}`,
      );
    }
  }

  // 5. Server events
  if (next.eventSeq > prev.eventSeq && next.lastEvent) {
    logGameEvent(next.lastEvent, playerNames, push);
  }

  // Vault jackpot collection (no robbery event)
  const vaultDelta = next.vaultPot - prev.vaultPot;
  if (vaultDelta < 0 && next.lastEvent?.type !== "vault_robbery") {
    for (const player of next.players) {
      const before = prev.cash[player.playerId];
      if (before === undefined) {
        continue;
      }
      const delta = player.cash - before;
      if (delta > 0) {
        push(
          `${nameOf(player.playerId, playerNames)} collected $${delta} from The Vault`,
        );
        break;
      }
    }
  }

  // Cash deltas for payments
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
  const loanTouched = (playerId: string) =>
    (prev.loans?.[playerId] ?? 0) !== (next.loans?.[playerId] ?? 0);

  // 6. Rent and payments (after card draw so card-caused auto-pays read correctly)
  if (gainers.length === 1 && losers.length >= 2) {
    const gainer = gainers[0]!;
    push(
      `${losers.length} players paid $${Math.abs(losers[0]!.delta)} each to ${nameOf(gainer.playerId, playerNames)}`,
    );
  } else if (losers.length === 1 && gainers.length === 1) {
    const loser = losers[0]!;
    const gainer = gainers[0]!;
    if (loser.delta === -gainer.delta) {
      const space = spaceAtPosition(next, loser.playerId);
      const owner = space ? next.ownership[space.id] : null;
      const prevPos = prev.positions[loser.playerId];
      const nextPos = next.players.find(
        (p) => p.playerId === loser.playerId,
      )?.position;
      const moved =
        prevPos !== undefined && nextPos !== undefined && prevPos !== nextPos;
      if (action === "accept_trade") {
        // Covered by the trade completion line.
      } else if (owner === gainer.playerId && space && moved) {
        push(
          `${nameOf(loser.playerId, playerNames)} paid $${gainer.delta} rent on ${space.name} to ${nameOf(gainer.playerId, playerNames)}`,
        );
      } else {
        push(
          `${nameOf(loser.playerId, playerNames)} paid $${gainer.delta} to ${nameOf(gainer.playerId, playerNames)}`,
        );
      }
    }
  } else if (losers.length === 1 && gainers.length === 0 && vaultDelta > 0) {
    const loser = losers[0]!;
    if (action === "pay_tax") {
      push(
        `${nameOf(loser.playerId, playerNames)} paid $${-loser.delta} tax`,
      );
    } else {
      push(
        `${nameOf(loser.playerId, playerNames)} paid $${-loser.delta} to the bank`,
      );
    }
  } else if (
    losers.length === 0 &&
    gainers.length === 1 &&
    vaultDelta < 0 &&
    next.lastEvent?.type !== "vault_robbery"
  ) {
    const alreadyLoggedVault = entries.some(
      (entry) =>
        entry.text.includes("collected") && entry.text.includes("Vault"),
    );
    if (!alreadyLoggedVault) {
      push(
        `${nameOf(gainers[0]!.playerId, playerNames)} collected $${gainers[0]!.delta} from the bank`,
      );
    }
  } else if (
    losers.length === 1 &&
    gainers.length === 0 &&
    vaultDelta === 0 &&
    (action === "repay_loan" || loanTouched(losers[0]!.playerId))
  ) {
    const loser = losers[0]!;
    push(
      `${nameOf(loser.playerId, playerNames)} repaid $${-loser.delta} on their loan`,
    );
  } else if (
    losers.length === 0 &&
    gainers.length === 1 &&
    vaultDelta === 0 &&
    (action === "borrow_loan" || loanTouched(gainers[0]!.playerId))
  ) {
    const gainer = gainers[0]!;
    const balance = next.loans?.[gainer.playerId] ?? 0;
    push(
      `${nameOf(gainer.playerId, playerNames)} borrowed $${gainer.delta} (loan $${balance})`,
    );
  }

  // 7. Jail
  for (const player of next.players) {
    if (wasSentToJail(prev, next, player.playerId)) {
      const rollerId = currentTurnId;
      const doublesJail =
        next.lastDiceRoll &&
        next.lastDiceRoll[0] === next.lastDiceRoll[1] &&
        rollerId === player.playerId;
      if (!doublesJail) {
        push(
          `${nameOf(player.playerId, playerNames)} was sent to the Audit Office`,
        );
      }
    } else if (
      (prev.jailed[player.playerId] ?? false) &&
      !(player.playerId in next.jail)
    ) {
      const name = nameOf(player.playerId, playerNames);
      if (action === "use_audit_card") {
        push(`${name} used an Audit release card and left jail`);
      } else if (
        action === "pay_jail_fine" ||
        action === "pay_debt"
      ) {
        push(`${name} paid $${JAIL_FINE} to leave jail`);
      } else if (
        action === "roll_dice" ||
        action === "debug_roll_dice" ||
        (next.lastDiceRoll &&
          next.lastDiceRoll[0] === next.lastDiceRoll[1])
      ) {
        push(`${name} rolled doubles and left jail`);
      } else {
        push(`${name} left jail`);
      }
    }
  }

  // 8. Trades
  if (!prev.pendingTradeFrom && next.pendingTrade) {
    push(
      `${nameOf(next.pendingTrade.fromPlayerId, playerNames)} proposed a trade to ${nameOf(next.pendingTrade.toPlayerId, playerNames)}`,
    );
  }
  if (tradeJustCleared && prev.pendingTradeFrom && prev.pendingTradeTo) {
    const fromName = nameOf(prev.pendingTradeFrom, playerNames);
    const toName = nameOf(prev.pendingTradeTo, playerNames);
    if (next.lastActionType === "counter_offer" || next.tradeDraft) {
      push(
        `${nameOf(next.tradeDraft?.fromPlayerId ?? prev.pendingTradeTo, playerNames)} is composing a counter-offer`,
      );
    } else if (next.lastActionType === "accept_trade") {
      push(`${fromName} and ${toName} completed a trade`);
    } else if (next.lastActionType === "cancel_trade") {
      push(`${fromName} cancelled a trade with ${toName}`);
    } else if (next.lastActionType === "reject_trade") {
      push(`${fromName} and ${toName}'s trade was rejected`);
    } else {
      push(`${fromName} and ${toName} did not complete a trade`);
    }
  }

  // 9. Buildings and mortgage
  if (!bankruptThisUpdate) {
    for (const [spaceId, level] of Object.entries(next.buildings)) {
      const prevLevel = prev.buildings[spaceId] ?? 0;
      if (level > prevLevel) {
        const ownerId = next.ownership[spaceId];
        push(
          `${nameOf(ownerId, playerNames)} built a ${buildingLabel(level as BuildingLevel)} on ${spaceName(spaceId)}`,
        );
      } else if (level < prevLevel) {
        const ownerId = next.ownership[spaceId];
        push(
          `${nameOf(ownerId, playerNames)} sold a ${buildingLabel(prevLevel as BuildingLevel)} on ${spaceName(spaceId)}`,
        );
      }
    }
    for (const [spaceId, mortgaged] of Object.entries(next.mortgaged)) {
      const wasMortgaged = prev.mortgaged[spaceId] ?? false;
      if (mortgaged && !wasMortgaged) {
        const ownerId = next.ownership[spaceId];
        push(
          `${nameOf(ownerId, playerNames)} mortgaged ${spaceName(spaceId)}`,
        );
      } else if (!mortgaged && wasMortgaged) {
        const ownerId = next.ownership[spaceId];
        push(
          `${nameOf(ownerId, playerNames)} unmortgaged ${spaceName(spaceId)}`,
        );
      }
    }
  }

  // 10. Property acquisitions
  if (!tradeJustCompleted && !bankruptThisUpdate) {
    for (const [spaceId, ownerId] of Object.entries(next.ownership)) {
      if (prev.ownership[spaceId] !== ownerId) {
        const viaAuction =
          prev.auctionActive &&
          !next.auction &&
          prev.auctionSpaceId === spaceId;
        if (viaAuction || action === "auction_pass" || action === "auction_bid") {
          push(
            `${nameOf(ownerId, playerNames)} won ${spaceName(spaceId)} at auction`,
          );
        } else if (
          action === "buy_property" ||
          action === null ||
          action === undefined
        ) {
          push(
            `${nameOf(ownerId, playerNames)} bought ${spaceName(spaceId)}`,
          );
        }
      }
    }
  }

  if (
    action === "pass_property" &&
    prev.pendingSpaceId &&
    !next.pendingSpaceId &&
    !next.ownership[prev.pendingSpaceId]
  ) {
    const passerId = currentTurnId ?? prev.currentTurnPlayerId;
    push(
      `${nameOf(passerId, playerNames)} passed on buying ${spaceName(prev.pendingSpaceId)}`,
    );
  }

  // 11. Auction
  if (next.auction && !prev.auctionActive) {
    push(`Auction started for ${spaceName(next.auction.spaceId)}`);
  }
  if (
    next.auction &&
    prev.auctionActive &&
    next.auction.highBid > prev.auctionHighBid &&
    next.auction.highBidderId
  ) {
    push(
      `${nameOf(next.auction.highBidderId, playerNames)} bid $${next.auction.highBid} on ${spaceName(next.auction.spaceId)}`,
    );
  }

  // 12. Salary negotiation
  for (const player of next.players) {
    const beforeRaise = prev.salaryRaisePercent[player.playerId] ?? 0;
    const afterRaise = player.salaryRaisePercent ?? 0;
    if (afterRaise > beforeRaise) {
      const gained = afterRaise - beforeRaise;
      push(
        `${nameOf(player.playerId, playerNames)} negotiated a +${gained}% raise (PAYDAY now $${paydaySalary(afterRaise)})`,
      );
    }
  }
  if (
    prev.negotiationSuccess === null &&
    next.salaryNegotiation?.success === false
  ) {
    push(
      `${nameOf(next.salaryNegotiation.playerId, playerNames)}'s raise was declined`,
    );
  }

  // 13. Bankruptcy and game over
  for (const player of next.players) {
    if (!(prev.bankrupt[player.playerId] ?? false) && player.bankrupt) {
      push(`${nameOf(player.playerId, playerNames)} went bankrupt`);
    }
  }
  if (!prev.winnerId && next.winnerId) {
    push(`${nameOf(next.winnerId, playerNames)} wins the game`);
  }

  // 14. Turn change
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
