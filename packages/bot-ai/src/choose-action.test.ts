import { createInitialState, listLegalActions } from "@repo/engine";
import { describe, expect, it, beforeEach } from "vitest";
import { chooseAction, resetTradeMemory } from "./choose-action";

describe("chooseAction", () => {
  beforeEach(() => {
    resetTradeMemory();
  });

  it("rolls at the start of a turn", () => {
    const state = createInitialState(["bot:1", "local:host"]);
    const action = chooseAction(state, "bot:1", () => 0);
    expect(action).toEqual({ type: "roll_dice" });
  });

  it("acknowledges cards when that is the only progress action", () => {
    const state = createInitialState(["bot:1", "local:host"]);
    state.phase = "card_decision";
    state.pendingCard = {
      deck: "wildcard",
      cardId: "test",
      playerId: "bot:1",
      text: "Test",
    };
    const action = chooseAction(state, "bot:1", () => 0);
    expect(action).toEqual({ type: "acknowledge_card" });
  });

  it("rejects weak incoming trades", () => {
    const state = createInitialState(["bot:1", "local:host"]);
    state.pendingTrade = {
      fromPlayerId: "local:host",
      toPlayerId: "bot:1",
      fromCash: 10,
      toCash: 200,
      fromProperties: [],
      toProperties: [],
      fromAuditRelease: { wildcard: false, bailout_fund: false },
      toAuditRelease: { wildcard: false, bailout_fund: false },
    };
    const action = chooseAction(state, "bot:1", () => 0);
    expect(action).toEqual({ type: "reject_trade" });
  });

  it("accepts clearly valuable incoming trades", () => {
    const state = createInitialState(["bot:1", "local:host"]);
    state.ownership["scrap-yard"] = "local:host";
    state.pendingTrade = {
      fromPlayerId: "local:host",
      toPlayerId: "bot:1",
      fromCash: 300,
      toCash: 20,
      fromProperties: ["scrap-yard"],
      toProperties: [],
      fromAuditRelease: { wildcard: false, bailout_fund: false },
      toAuditRelease: { wildcard: false, bailout_fund: false },
    };
    const action = chooseAction(state, "bot:1", () => 0);
    expect(action).toEqual({ type: "accept_trade" });
  });

  it("only returns actions that are legal for turn_end end_turn", () => {
    const state = createInitialState(["bot:1", "local:host"]);
    state.phase = "turn_end";
    const action = chooseAction(state, "bot:1", () => 0.99);
    expect(action).not.toBeNull();
    const legal = listLegalActions(state, "bot:1");
    expect(legal).toContainEqual(action);
  });

  it("places a race bet when flush and rng allows", () => {
    const state = createInitialState(["bot:1", "local:host"]);
    state.phase = "go_race_betting";
    state.players[0] = { ...state.players[0]!, cash: 800 };
    state.goRace = {
      landingPlayerId: "local:host",
      stage: "betting",
      bets: {},
      winnerColor: null,
      bettingDeadlineMs: Date.now() + 15_000,
      raceStartedAtMs: null,
    };
    const action = chooseAction(state, "bot:1", () => 0);
    expect(action?.type).toBe("place_race_bet");
  });

  it("passes race bets when cash is tight", () => {
    const state = createInitialState(["bot:1", "local:host"]);
    state.phase = "go_race_betting";
    state.players[0] = { ...state.players[0]!, cash: 50 };
    state.goRace = {
      landingPlayerId: "local:host",
      stage: "betting",
      bets: {},
      winnerColor: null,
      bettingDeadlineMs: Date.now() + 15_000,
      raceStartedAtMs: null,
    };
    const action = chooseAction(state, "bot:1", () => 0);
    expect(action).toEqual({ type: "pass_race_bet" });
  });

  it("passes a buy when cash-poor versus a rich opponent", () => {
    const state = createInitialState(["bot:1", "local:host"]);
    state.phase = "buy_decision";
    state.pendingSpaceId = "zenith-tower";
    state.players[0] = { ...state.players[0]!, cash: 40, position: 37 };
    state.players[1] = { ...state.players[1]!, cash: 1500 };
    const action = chooseAction(state, "bot:1", () => 0);
    expect(action).toEqual({ type: "pass_property" });
  });

  it("bids above a token amount when it can compete in an auction", () => {
    const state = createInitialState(["bot:1", "local:host"]);
    state.phase = "auction";
    state.pendingSpaceId = "scrap-yard";
    state.auction = {
      spaceId: "scrap-yard",
      highBid: 5,
      highBidderId: "local:host",
      passedPlayerIds: [],
      disqualifiedBidderIds: [],
      activeBidderId: "bot:1",
      initiatorId: "local:host",
    };
    state.players[0] = { ...state.players[0]!, cash: 800 };
    const action = chooseAction(state, "bot:1", () => 0);
    expect(action?.type).toBe("auction_bid");
    if (action?.type === "auction_bid") {
      expect(action.amount).toBeGreaterThanOrEqual(10);
    }
  });

  it("mortgages a railroad instead of selling houses for a small debt", () => {
    const state = createInitialState(["bot:1", "local:host"]);
    state.phase = "debt_decision";
    state.ownership = {
      "scrap-yard": "bot:1",
      "rustbelt-foundry": "bot:1",
      "ironclad-freight": "bot:1",
    };
    state.buildings = {
      "scrap-yard": 1,
      "rustbelt-foundry": 1,
    };
    state.pendingDebtQueue = [
      {
        debtorId: "bot:1",
        creditorId: "local:host",
        amount: 30,
        reason: "rent",
      },
    ];
    state.players[0] = { ...state.players[0]!, cash: 10 };
    const action = chooseAction(state, "bot:1", () => 0);
    expect(action).toEqual({
      type: "mortgage_property",
      spaceId: "ironclad-freight",
    });
  });

  it("unmortgages a street tile when that completes a buildable set", () => {
    const state = createInitialState(["bot:1", "local:host"]);
    state.phase = "turn_end";
    state.currentTurnIndex = 0;
    state.ownership = {
      "scrap-yard": "bot:1",
      "rustbelt-foundry": "bot:1",
    };
    state.mortgaged = { "scrap-yard": true };
    state.players[0] = { ...state.players[0]!, cash: 1500 };
    const action = chooseAction(state, "bot:1", () => 0.99);
    expect(action).toEqual({
      type: "unmortgage_property",
      spaceId: "scrap-yard",
    });
  });

  it("attempts a tax bribe when flush", () => {
    const state = createInitialState(["bot:1", "local:host"]);
    state.phase = "tax_decision";
    state.currentTurnIndex = 0;
    state.taxBribe = {
      playerId: "bot:1",
      spaceId: "income-tax",
      taxAmount: 200,
      caught: null,
    };
    state.players[0] = { ...state.players[0]!, cash: 1500 };
    const action = chooseAction(state, "bot:1", () => 0);
    expect(action).toEqual({ type: "attempt_tax_bribe" });
  });

  it("rejects a below-list cash bid for the street that finishes a set", () => {
    const state = createInitialState(["bot:1", "local:host"]);
    state.ownership = {
      "scrap-yard": "bot:1",
      "rustbelt-foundry": "local:host",
    };
    state.pendingTrade = {
      fromPlayerId: "local:host",
      toPlayerId: "bot:1",
      fromCash: 54,
      toCash: 0,
      fromProperties: [],
      toProperties: ["scrap-yard"],
      fromAuditRelease: { wildcard: false, bailout_fund: false },
      toAuditRelease: { wildcard: false, bailout_fund: false },
    };
    const action = chooseAction(state, "bot:1", () => 0);
    expect(action).toEqual({ type: "reject_trade" });
  });

  it("accepts a monopoly premium for the street that finishes the buyer's set", () => {
    const state = createInitialState(["bot:1", "local:host"]);
    state.ownership = {
      "scrap-yard": "bot:1",
      "rustbelt-foundry": "local:host",
    };
    state.pendingTrade = {
      fromPlayerId: "local:host",
      toPlayerId: "bot:1",
      fromCash: 90,
      toCash: 0,
      fromProperties: [],
      toProperties: ["scrap-yard"],
      fromAuditRelease: { wildcard: false, bailout_fund: false },
      toAuditRelease: { wildcard: false, bailout_fund: false },
    };
    const action = chooseAction(state, "bot:1", () => 0);
    expect(action).toEqual({ type: "accept_trade" });
  });

  it("bids and accepts less when the monopoly street is mortgaged", () => {
    const state = createInitialState(["bot:1", "local:host"]);
    state.phase = "turn_end";
    state.currentTurnIndex = 0;
    state.ownership = {
      "rustbelt-foundry": "bot:1",
      "scrap-yard": "local:host",
    };
    state.mortgaged = { "scrap-yard": true };
    const opening = chooseAction(state, "bot:1", () => 0);
    expect(opening?.type).toBe("propose_trade");
    if (opening?.type === "propose_trade") {
      expect(opening.offerCash).toBe(39);
    }

    state.phase = "roll";
    state.pendingTrade = {
      fromPlayerId: "bot:1",
      toPlayerId: "local:host",
      fromCash: 50,
      toCash: 0,
      fromProperties: [],
      toProperties: ["scrap-yard"],
      fromAuditRelease: { wildcard: false, bailout_fund: false },
      toAuditRelease: { wildcard: false, bailout_fund: false },
    };
    expect(chooseAction(state, "local:host", () => 0)).toEqual({
      type: "accept_trade",
    });
  });

  it("opens a monopoly bid above list price", () => {
    const state = createInitialState(["bot:1", "local:host"]);
    state.phase = "turn_end";
    state.currentTurnIndex = 0;
    state.ownership = {
      "rustbelt-foundry": "bot:1",
      "scrap-yard": "local:host",
    };
    const action = chooseAction(state, "bot:1", () => 0);
    expect(action?.type).toBe("propose_trade");
    if (action?.type === "propose_trade") {
      expect(action.offerCash).toBe(75);
      expect(action.requestProperties).toEqual(["scrap-yard"]);
    }
  });

  it("raises a rejected monopoly bid to the seller's ask", () => {
    const state = createInitialState(["bot:1", "local:host"]);
    state.phase = "turn_end";
    state.currentTurnIndex = 0;
    state.ownership = {
      "rustbelt-foundry": "bot:1",
      "scrap-yard": "local:host",
    };
    state.tradeDraft = {
      fromPlayerId: "bot:1",
      toPlayerId: "local:host",
      isCounter: false,
      prefilled: {
        toPlayerId: "local:host",
        fromCash: 75,
        toCash: 0,
        fromProperties: [],
        toProperties: ["scrap-yard"],
        fromAuditRelease: { wildcard: false, bailout_fund: false },
        toAuditRelease: { wildcard: false, bailout_fund: false },
      },
    };
    const action = chooseAction(state, "bot:1", () => 0);
    expect(action).toEqual({
      type: "propose_trade",
      toPlayerId: "local:host",
      offerCash: 90,
      requestCash: 0,
      offerProperties: [],
      requestProperties: ["scrap-yard"],
      offerAuditRelease: { wildcard: false, bailout_fund: false },
      requestAuditRelease: { wildcard: false, bailout_fund: false },
    });
  });

  it("drops a monopoly bid it cannot improve and does not repeat it immediately", () => {
    const state = createInitialState(["bot:1", "local:host"]);
    state.phase = "turn_end";
    state.currentTurnIndex = 0;
    state.ownership = {
      "rustbelt-foundry": "bot:1",
      "scrap-yard": "local:host",
    };
    state.tradeDraft = {
      fromPlayerId: "bot:1",
      toPlayerId: "local:host",
      isCounter: false,
      prefilled: {
        toPlayerId: "local:host",
        fromCash: 90,
        toCash: 0,
        fromProperties: [],
        toProperties: ["scrap-yard"],
        fromAuditRelease: { wildcard: false, bailout_fund: false },
        toAuditRelease: { wildcard: false, bailout_fund: false },
      },
    };
    expect(chooseAction(state, "bot:1", () => 0)).toEqual({
      type: "cancel_trade",
    });

    state.tradeDraft = null;
    const again = chooseAction(state, "bot:1", () => 0);
    expect(again).toEqual({ type: "end_turn" });
  });
});
