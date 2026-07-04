import { afterEach, describe, expect, it, vi } from "vitest";
import { GO_SALARY, JAIL_FINE, STARTING_CASH } from "@repo/shared";
import type { GameState } from "@repo/types";
import { applyAction, createInitialState } from "./apply";
import { getAuctionOrder } from "./auction";
import { computeRent } from "./rent";
import * as movement from "./movement";

afterEach(() => {
  vi.restoreAllMocks();
});

function players(state: GameState) {
  return state.players.map((player) => ({ ...player }));
}

describe("createInitialState", () => {
  it("creates state for 2-6 unique players", () => {
    const state = createInitialState(["p1", "p2", "p3"]);

    expect(state.players).toHaveLength(3);
    expect(state.players[0]).toMatchObject({
      playerId: "p1",
      seat: 0,
      position: 0,
      cash: STARTING_CASH,
      bankrupt: false,
    });
    expect(state.phase).toBe("roll");
    expect(state.turnNumber).toBe(1);
    expect(state.winnerId).toBeNull();
    expect(state.pendingDebtQueue).toEqual([]);
  });

  it("rejects invalid player counts", () => {
    expect(() => createInitialState(["p1"])).toThrow();
    expect(() =>
      createInitialState(["p1", "p2", "p3", "p4", "p5", "p6", "p7"]),
    ).toThrow();
  });

  it("rejects duplicate player IDs", () => {
    expect(() => createInitialState(["p1", "p1"])).toThrow();
  });
});

describe("applyAction", () => {
  it("runs roll -> buy -> end turn -> next player roll phase", () => {
    vi.spyOn(movement, "rollDice").mockReturnValue([1, 0]);

    let state = createInitialState(["p1", "p2"]);
    const roll = applyAction(state, { type: "roll_dice" }, "p1");
    expect(roll.ok).toBe(true);
    if (!roll.ok) return;

    state = roll.state;
    expect(state.phase).toBe("buy_decision");
    expect(state.pendingSpaceId).toBe("mediterranean-avenue");

    const buy = applyAction(state, { type: "buy_property" }, "p1");
    expect(buy.ok).toBe(true);
    if (!buy.ok) return;

    state = buy.state;
    expect(state.ownership["mediterranean-avenue"]).toBe("p1");
    expect(state.players[0]?.cash).toBe(STARTING_CASH - 60);
    expect(state.phase).toBe("turn_end");

    const end = applyAction(state, { type: "end_turn" }, "p1");
    expect(end.ok).toBe(true);
    if (!end.ok) return;

    state = end.state;
    expect(state.currentTurnIndex).toBe(1);
    expect(state.phase).toBe("roll");
    expect(state.players[1]?.playerId).toBe("p2");
  });

  it("charges rent when landing on an owned property", () => {
    vi.spyOn(movement, "rollDice").mockReturnValue([1, 0]);

    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      ownership: { "mediterranean-avenue": "p2" },
    };

    const roll = applyAction(state, { type: "roll_dice" }, "p1");
    expect(roll.ok).toBe(true);
    if (!roll.ok) return;

    state = roll.state;
    expect(state.phase).toBe("turn_end");
    expect(state.players[0]?.cash).toBe(STARTING_CASH - 2);
    expect(state.players[1]?.cash).toBe(STARTING_CASH + 2);
  });

  it("enters debt_decision when landing on owned property without enough cash", () => {
    vi.spyOn(movement, "rollDice").mockReturnValue([1, 0]);

    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      ownership: { "mediterranean-avenue": "p2" },
      players: players(state).map((player, index) =>
        index === 0 ? { ...player, cash: 1 } : player,
      ),
    };

    const roll = applyAction(state, { type: "roll_dice" }, "p1");
    expect(roll.ok).toBe(true);
    if (!roll.ok) return;

    expect(roll.state.phase).toBe("debt_decision");
    expect(roll.state.pendingDebtQueue[0]?.amount).toBe(2);
  });

  it("bankrupts player who cannot pay rent and transfers assets to creditor", () => {
    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      ownership: {
        "mediterranean-avenue": "p1",
        "baltic-avenue": "p1",
      },
      mortgaged: {
        "mediterranean-avenue": true,
        "baltic-avenue": true,
      },
      pendingDebtQueue: [
        {
          debtorId: "p1",
          creditorId: "p2",
          amount: 500,
          reason: "rent",
          spaceId: "mediterranean-avenue",
        },
      ],
      phase: "debt_decision",
      players: players(state).map((player, index) =>
        index === 0 ? { ...player, position: 1, cash: 1 } : player,
      ),
    };

    const pay = applyAction(state, { type: "pay_debt" }, "p1");
    expect(pay.ok).toBe(true);
    if (!pay.ok) return;

    expect(pay.state.players[0]?.bankrupt).toBe(true);
    expect(pay.state.ownership["mediterranean-avenue"]).toBe("p2");
    expect(pay.state.ownership["baltic-avenue"]).toBe("p2");
    expect(pay.state.players[1]?.cash).toBe(STARTING_CASH + 1);
    expect(pay.state.winnerId).toBe("p2");
    expect(pay.state.phase).toBe("finished");
  });

  it("enters buy_decision on unowned property and pass ends turn", () => {
    vi.spyOn(movement, "rollDice").mockReturnValue([1, 0]);

    let state = createInitialState(["p1", "p2"]);
    const roll = applyAction(state, { type: "roll_dice" }, "p1");
    expect(roll.ok).toBe(true);
    if (!roll.ok) return;

    state = roll.state;
    expect(state.phase).toBe("buy_decision");

    const pass = applyAction(state, { type: "pass_property" }, "p1");
    expect(pass.ok).toBe(true);
    if (!pass.ok) return;

    expect(pass.state.phase).toBe("turn_end");
    expect(pass.state.pendingSpaceId).toBeNull();
  });

  it("rejects buying when player cannot afford property", () => {
    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      phase: "buy_decision",
      pendingSpaceId: "boardwalk",
      players: players(state).map((player, index) =>
        index === 0 ? { ...player, position: 39, cash: 100 } : player,
      ),
    };

    const buy = applyAction(state, { type: "buy_property" }, "p1");
    expect(buy.ok).toBe(false);
    if (buy.ok) return;

    expect(buy.reason).toBe("Cannot buy this property");
  });

  it("adds GO salary when passing GO", () => {
    vi.spyOn(movement, "rollDice").mockReturnValue([2, 3]);

    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      players: players(state).map((player, index) =>
        index === 0 ? { ...player, position: 38 } : player,
      ),
    };

    const roll = applyAction(state, { type: "roll_dice" }, "p1");
    expect(roll.ok).toBe(true);
    if (!roll.ok) return;

    expect(roll.state.players[0]?.position).toBe(3);
    expect(roll.state.players[0]?.cash).toBe(STARTING_CASH + GO_SALARY);
  });

  it("scales railroad rent by number owned", () => {
    vi.spyOn(movement, "rollDice").mockReturnValue([1, 0]);

    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      ownership: {
        "reading-railroad": "p2",
        "pennsylvania-railroad": "p2",
      },
      players: players(state).map((player, index) =>
        index === 0 ? { ...player, position: 4 } : player,
      ),
    };

    const roll = applyAction(state, { type: "roll_dice" }, "p1");
    expect(roll.ok).toBe(true);
    if (!roll.ok) return;

    expect(roll.state.players[0]?.cash).toBe(STARTING_CASH - 50);
    expect(roll.state.players[1]?.cash).toBe(STARTING_CASH + 50);
  });

  it("skips bankrupt players when advancing turn", () => {
    let state = createInitialState(["p1", "p2", "p3"]);
    state = {
      ...state,
      currentTurnIndex: 0,
      phase: "turn_end",
      players: players(state).map((player, index) =>
        index === 1 ? { ...player, bankrupt: true } : player,
      ),
    };

    const end = applyAction(state, { type: "end_turn" }, "p1");
    expect(end.ok).toBe(true);
    if (!end.ok) return;

    expect(end.state.currentTurnIndex).toBe(2);
    expect(end.state.phase).toBe("roll");
  });

  it("doubles rent with a full color monopoly and no houses", () => {
    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      ownership: {
        "mediterranean-avenue": "p2",
        "baltic-avenue": "p2",
      },
      phase: "turn_end",
      players: players(state).map((player, index) =>
        index === 0 ? { ...player, position: 1 } : player,
      ),
    };

    expect(computeRent(state, "mediterranean-avenue", "p2")).toBe(4);
  });

  it("draws a community chest card when landing on one", () => {
    vi.spyOn(movement, "rollDice").mockReturnValue([2, 0]);

    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      players: players(state).map((player, index) =>
        index === 0 ? { ...player, position: 0 } : player,
      ),
    };

    const roll = applyAction(state, { type: "roll_dice" }, "p1");
    expect(roll.ok).toBe(true);
    if (!roll.ok) return;

    expect(roll.state.pendingCard?.deck).toBe("community");
    expect(roll.state.phase).toBe("card_decision");
  });

  it("sends player to jail on three consecutive doubles", () => {
    vi.spyOn(movement, "rollDice").mockReturnValue([1, 1]);

    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      consecutiveDoubles: 2,
      phase: "roll",
      players: players(state).map((player, index) =>
        index === 0 ? { ...player, position: 10 } : player,
      ),
    };

    const roll = applyAction(state, { type: "roll_dice" }, "p1");
    expect(roll.ok).toBe(true);
    if (!roll.ok) return;

    expect(roll.state.phase).toBe("turn_end");
    expect(roll.state.jail["p1"]).toBeDefined();
    expect(roll.state.players[0]?.position).toBe(10);
    expect(roll.state.consecutiveDoubles).toBe(0);
  });

  it("adds tax payments to the free parking pot", () => {
    vi.spyOn(movement, "rollDice").mockReturnValue([1, 0]);

    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      players: players(state).map((player, index) =>
        index === 0 ? { ...player, position: 3 } : player,
      ),
    };

    const roll = applyAction(state, { type: "roll_dice" }, "p1");
    expect(roll.ok).toBe(true);
    if (!roll.ok) return;

    expect(roll.state.freeParkingPot).toBe(200);
  });

  it("enters debt_decision for income tax when player is short on cash", () => {
    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      phase: "roll",
      players: players(state).map((player, index) =>
        index === 0 ? { ...player, position: 3, cash: 50 } : player,
      ),
    };

    vi.spyOn(movement, "rollDice").mockReturnValue([1, 0]);
    const roll = applyAction(state, { type: "roll_dice" }, "p1");
    expect(roll.ok).toBe(true);
    if (!roll.ok) return;

    expect(roll.state.phase).toBe("debt_decision");
    expect(roll.state.pendingDebtQueue[0]?.amount).toBe(200);
    expect(roll.state.pendingDebtQueue[0]?.reason).toBe("tax");
  });

  it("runs an auction starting with the player after the initiator", () => {
    vi.spyOn(movement, "rollDice").mockReturnValue([1, 0]);

    let state = createInitialState(["p1", "p2", "p3"]);
    const roll = applyAction(state, { type: "roll_dice" }, "p1");
    expect(roll.ok).toBe(true);
    if (!roll.ok) return;

    state = roll.state;
    const auction = applyAction(state, { type: "start_auction" }, "p1");
    expect(auction.ok).toBe(true);
    if (!auction.ok) return;

    expect(auction.state.phase).toBe("auction");
    expect(auction.state.auction?.spaceId).toBe("mediterranean-avenue");
    expect(auction.state.auction?.activeBidderId).toBe("p2");
    expect(getAuctionOrder(auction.state, "p1")).toEqual(["p2", "p3", "p1"]);
  });

  it("allows trading mortgaged properties and charges receiver 10% interest", () => {
    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      ownership: { "mediterranean-avenue": "p1" },
      mortgaged: { "mediterranean-avenue": true },
      phase: "turn_end",
    };

    const propose = applyAction(
      state,
      {
        type: "propose_trade",
        toPlayerId: "p2",
        offerCash: 0,
        requestCash: 0,
        offerProperties: ["mediterranean-avenue"],
        requestProperties: [],
        offerJailCards: { chance: 0, community: 0 },
        requestJailCards: { chance: 0, community: 0 },
      },
      "p1",
    );
    expect(propose.ok).toBe(true);
    if (!propose.ok) return;

    const accept = applyAction(propose.state, { type: "accept_trade" }, "p2");
    expect(accept.ok).toBe(true);
    if (!accept.ok) return;

    expect(accept.state.ownership["mediterranean-avenue"]).toBe("p2");
    expect(accept.state.mortgaged["mediterranean-avenue"]).toBe(true);
    expect(accept.state.freeParkingPot).toBe(3);
    expect(accept.state.players[1]?.cash).toBe(STARTING_CASH - 3);
  });

  it("transfers jail cards in a trade", () => {
    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      phase: "turn_end",
      jailCards: { p1: { chance: 1, community: 0 } },
      jailCardInventory: { p1: { chance: [4], community: [] } },
    };

    const propose = applyAction(
      state,
      {
        type: "propose_trade",
        toPlayerId: "p2",
        offerCash: 0,
        requestCash: 0,
        offerProperties: [],
        requestProperties: [],
        offerJailCards: { chance: 1, community: 0 },
        requestJailCards: { chance: 0, community: 0 },
      },
      "p1",
    );
    expect(propose.ok).toBe(true);
    if (!propose.ok) return;

    const accept = applyAction(propose.state, { type: "accept_trade" }, "p2");
    expect(accept.ok).toBe(true);
    if (!accept.ok) return;

    expect(accept.state.jailCards["p2"]).toEqual({ chance: 1, community: 0 });
    expect(accept.state.jailCardInventory["p2"]?.chance).toEqual([4]);
    expect(accept.state.jailCards["p1"]).toBeUndefined();
  });

  it("returns a used jail card to the bottom of the deck", () => {
    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      phase: "jail_decision",
      jail: { p1: { turns: 1 } },
      jailCards: { p1: { chance: 1, community: 0 } },
      jailCardInventory: { p1: { chance: [7], community: [] } },
      chanceDeck: [1, 2, 3],
      players: players(state).map((player, index) =>
        index === 0 ? { ...player, position: 10 } : player,
      ),
    };

    const use = applyAction(
      state,
      { type: "use_jail_card", deck: "chance" },
      "p1",
    );
    expect(use.ok).toBe(true);
    if (!use.ok) return;

    expect(use.state.chanceDeck).toEqual([1, 2, 3, 7]);
    expect(use.state.jailCards["p1"]).toBeUndefined();
    expect(use.state.phase).toBe("roll");
  });

  it("queues collect_from_all debts for each player", () => {
    let state = createInitialState(["p1", "p2", "p3"]);
    state = {
      ...state,
      phase: "debt_decision",
      pendingCard: {
        deck: "community",
        cardId: "cc-7",
        text: "Grand Opera opening",
      },
      resumePhase: "card_decision",
      pendingDebtQueue: [
        {
          debtorId: "p2",
          creditorId: "p1",
          amount: 50,
          reason: "card",
        },
        {
          debtorId: "p3",
          creditorId: "p1",
          amount: 50,
          reason: "card",
        },
      ],
    };

    const pay = applyAction(state, { type: "pay_debt" }, "p2");
    expect(pay.ok).toBe(true);
    if (!pay.ok) return;

    expect(pay.state.phase).toBe("debt_decision");
    expect(pay.state.pendingDebtQueue).toHaveLength(1);
    expect(pay.state.pendingDebtQueue[0]?.debtorId).toBe("p3");
    expect(pay.state.players[1]?.cash).toBe(STARTING_CASH - 50);
    expect(pay.state.players[0]?.cash).toBe(STARTING_CASH + 50);
  });

  it("reopens auction when the high bidder cannot afford their winning bid", () => {
    let state = createInitialState(["p1", "p2", "p3"]);
    state = {
      ...state,
      phase: "auction",
      auction: {
        spaceId: "mediterranean-avenue",
        highBid: 500,
        highBidderId: "p2",
        passedPlayerIds: ["p3"],
        disqualifiedBidderIds: [],
        activeBidderId: "p1",
        initiatorId: "p1",
      },
      players: players(state).map((player, index) =>
        index === 1 ? { ...player, cash: 100 } : player,
      ),
    };

    const pass = applyAction(state, { type: "auction_pass" }, "p1");
    expect(pass.ok).toBe(true);
    if (!pass.ok) return;

    expect(pass.state.phase).toBe("auction");
    expect(pass.state.auction?.highBid).toBe(0);
    expect(pass.state.auction?.disqualifiedBidderIds).toContain("p2");
    expect(pass.state.auction?.activeBidderId).toBe("p3");
    expect(pass.state.ownership["mediterranean-avenue"]).toBeUndefined();
  });

  it("uses debt_decision for jail fine when short on cash", () => {
    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      phase: "jail_decision",
      jail: { p1: { turns: 0 } },
      players: players(state).map((player, index) =>
        index === 0 ? { ...player, position: 10, cash: 10 } : player,
      ),
    };

    const fine = applyAction(state, { type: "pay_jail_fine" }, "p1");
    expect(fine.ok).toBe(true);
    if (!fine.ok) return;

    expect(fine.state.phase).toBe("debt_decision");
    expect(fine.state.pendingDebtQueue[0]).toMatchObject({
      amount: JAIL_FINE,
      reason: "jail",
      debtorId: "p1",
    });
  });
});
