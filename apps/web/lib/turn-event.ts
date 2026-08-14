import { BOARD_SPACES } from "@repo/shared";
import type { GameState } from "@repo/types";

export interface TurnEventDescription {
  actorId: string | null;
  actorName: string;
  headline: string;
  detail?: string;
}

export function getCardActorId(state: GameState): string | null {
  if (!state.pendingCard) {
    return null;
  }

  return (
    state.pendingCard.playerId ??
    state.players[state.currentTurnIndex]?.playerId ??
    null
  );
}

export function canResolvePendingCard(
  state: GameState,
  sessionUserId: string,
): boolean {
  if (state.phase !== "card_decision" || !state.pendingCard) {
    return false;
  }

  return getCardActorId(state) === sessionUserId;
}

export function getActiveActorId(state: GameState): string | null {
  if (state.phase === "debt_decision") {
    return state.pendingDebtQueue[0]?.debtorId ?? null;
  }

  if (state.phase === "auction") {
    return state.auction?.activeBidderId ?? null;
  }

  if (state.phase === "card_decision" && state.pendingCard) {
    return getCardActorId(state);
  }

  return state.players[state.currentTurnIndex]?.playerId ?? null;
}

function formatActorName(
  actorId: string | null,
  playerNames: Map<string, string>,
  sessionUserId?: string,
): string {
  if (!actorId) {
    return "A player";
  }

  if (sessionUserId && actorId === sessionUserId) {
    return "You";
  }

  return playerNames.get(actorId) ?? "A player";
}

function formatTurnHeadline(name: string): string {
  return name === "You" ? "Your turn" : `${name}'s turn`;
}

export function describeTurnEvent(
  state: GameState,
  playerNames: Map<string, string>,
  sessionUserId?: string,
): TurnEventDescription {
  const actorId = getActiveActorId(state);
  const actorName = playerNames.get(actorId ?? "") ?? "A player";
  const name = formatActorName(actorId, playerNames, sessionUserId);
  const pendingSpace = state.pendingSpaceId
    ? BOARD_SPACES.find((space) => space.id === state.pendingSpaceId)
    : null;

  if (state.pendingTrade) {
    const fromId = state.pendingTrade.fromPlayerId;
    const toId = state.pendingTrade.toPlayerId;
    const fromName = formatActorName(fromId, playerNames, sessionUserId);
    const toName = formatActorName(toId, playerNames, sessionUserId);
    return {
      actorId: fromId,
      actorName: playerNames.get(fromId) ?? "A player",
      headline: `${fromName} proposed a trade`,
      detail: `Waiting on ${toName}.`,
    };
  }

  if (state.tradeDraft) {
    const fromId = state.tradeDraft.fromPlayerId;
    const fromName = formatActorName(fromId, playerNames, sessionUserId);
    const isCounter = state.tradeDraft.isCounter === true;
    return {
      actorId: fromId,
      actorName: playerNames.get(fromId) ?? "A player",
      headline: isCounter
        ? `${fromName} ${fromName === "You" ? "are" : "is"} composing a counter-offer`
        : `${fromName} ${fromName === "You" ? "are" : "is"} considering a trade`,
      detail: isCounter
        ? "The original offer is withdrawn until they send a new one."
        : "Please hold while they compose their offer.",
    };
  }

  switch (state.phase) {
    case "roll": {
      const inJail = actorId ? actorId in state.jail : false;
      return {
        actorId,
        actorName,
        headline: inJail
          ? `${name} ${name === "You" ? "are" : "is"} in jail`
          : `${name} ${name === "You" ? "are" : "is"} rolling`,
        detail: inJail
          ? "Pay the fine, use a card, or roll for doubles."
          : "Waiting for the dice.",
      };
    }
    case "jail_decision":
      return {
        actorId,
        actorName,
        headline: `${name} ${name === "You" ? "are" : "is"} in jail`,
        detail: "Pay the fine, use a card, or roll for doubles.",
      };
    case "buy_decision":
      return {
        actorId,
        actorName,
        headline: `${name} ${name === "You" ? "are" : "is"} deciding on a property`,
        detail: pendingSpace?.name
          ? `Unowned: ${pendingSpace.name}${pendingSpace.price ? ` ($${pendingSpace.price})` : ""}`
          : undefined,
      };
    case "auction": {
      const highBid = state.auction?.highBid ?? 0;
      return {
        actorId,
        actorName,
        headline: `${name} ${name === "You" ? "are" : "is"} bidding`,
        detail: [
          pendingSpace?.name,
          highBid > 0 ? `High bid: $${highBid}` : "No bids yet",
        ]
          .filter(Boolean)
          .join(" · "),
      };
    }
    case "card_decision": {
      const deck =
        state.pendingCard?.deck === "wildcard" ? "Wildcard" : "Bailout Fund";
      return {
        actorId,
        actorName,
        headline: `${name} drew a ${deck}`,
        detail: "Player must resolve the card to continue.",
      };
    }
    case "debt_decision": {
      const debt = state.pendingDebtQueue[0];
      return {
        actorId,
        actorName,
        headline: `${name} ${name === "You" ? "owe" : "owes"} money`,
        detail: debt ? `Amount due: $${debt.amount}` : undefined,
      };
    }
    case "tax_decision": {
      const taxAmount = state.taxBribe?.taxAmount;
      return {
        actorId,
        actorName,
        headline: `${name} ${name === "You" ? "are" : "is"} facing a tax bill`,
        detail: pendingSpace?.name
          ? `${pendingSpace.name}${taxAmount != null ? ` — $${taxAmount}` : ""}`
          : taxAmount != null
            ? `$${taxAmount} due`
            : undefined,
      };
    }
    case "salary_negotiation":
      return {
        actorId,
        actorName,
        headline: `${name} ${name === "You" ? "are" : "is"} negotiating a raise`,
        detail: "Roll to attempt a salary increase.",
      };
    case "go_race_betting": {
      const hostId = state.goRace?.landingPlayerId ?? actorId;
      const hostName = formatActorName(hostId, playerNames, sessionUserId);
      return {
        actorId: hostId,
        actorName: playerNames.get(hostId ?? "") ?? "A player",
        headline: `${hostName} landed on GO`,
        detail: "GO Grand Prix — place your bets.",
      };
    }
    case "go_race":
      return {
        actorId,
        actorName,
        headline: "GO Grand Prix",
        detail: "The race is underway.",
      };
    case "turn_end":
      return {
        actorId,
        actorName,
        headline: formatTurnHeadline(name),
        detail: "Build, trade, or end turn.",
      };
    case "finished":
      return {
        actorId: state.winnerId,
        actorName: state.winnerId
          ? (playerNames.get(state.winnerId) ?? "A player")
          : "A player",
        headline: "Game over",
      };
    default:
      return {
        actorId,
        actorName,
        headline: formatTurnHeadline(name),
      };
  }
}
