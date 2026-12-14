import {
  GO_RACE_BETTING_MS,
  GO_RACE_DURATION_MS,
  GO_SALARY,
  JAIL_FINE,
  STARTING_CASH,
  getSpace,
} from "@repo/shared";
import type { GameState } from "@repo/types";
import { afterEach, describe, expect, it, vi } from "vitest";
import { applyAction } from "./apply";
import { getAuctionOrder } from "./auction";
import { pickRaceWinner, resolveStaleGoRace } from "./go-race";
import * as movement from "./movement";
import { computeRent } from "./rent";
import { createInitialState } from "./state";
import { players } from "./test-helpers";

afterEach(() => {
  vi.restoreAllMocks();
});

/** Roll onto a go_back-3 wildcard and acknowledge; returns post-ack state. */
function acknowledgeGoBack(state: GameState, actorId: string): GameState {
  const roll = applyAction(state, { type: "roll_dice" }, actorId);
  expect(roll.ok).toBe(true);
  if (!roll.ok) {
    throw new Error(roll.reason);
  }
  expect(roll.state.phase).toBe("card_decision");

  const ack = applyAction(roll.state, { type: "acknowledge_card" }, actorId);
  expect(ack.ok).toBe(true);
  if (!ack.ok) {
    throw new Error(ack.reason);
  }
  return ack.state;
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
    expect(state.finishReason).toBeNull();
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
    expect(state.pendingSpaceId).toBe("scrap-yard");

    const buy = applyAction(state, { type: "buy_property" }, "p1");
    expect(buy.ok).toBe(true);
    if (!buy.ok) return;

    state = buy.state;
    expect(state.ownership["scrap-yard"]).toBe("p1");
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
      ownership: { "scrap-yard": "p2" },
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
      ownership: { "scrap-yard": "p2" },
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

  it("auto-bankrupts when debt is unpayable and no assets remain", () => {
    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      ownership: { "scrap-yard": "p1" },
      mortgaged: { "scrap-yard": true },
      pendingDebtQueue: [
        {
          debtorId: "p1",
          creditorId: "p2",
          amount: 1000,
          reason: "rent",
          spaceId: "scrap-yard",
        },
      ],
      phase: "debt_decision",
      players: players(state).map((player, index) =>
        index === 0 ? { ...player, cash: 476 } : player,
      ),
    };

    const pay = applyAction(state, { type: "pay_debt" }, "p1");
    expect(pay.ok).toBe(true);
    if (!pay.ok) return;

    expect(pay.state.players[0]?.bankrupt).toBe(true);
    expect(pay.state.winnerId).toBe("p2");
    expect(pay.state.finishReason).toBe("last_standing");
    expect(pay.state.phase).toBe("finished");
  });

  it("bankrupts player who cannot pay rent and transfers assets to creditor", () => {
    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      ownership: {
        "scrap-yard": "p1",
        "rustbelt-foundry": "p1",
      },
      mortgaged: {
        "scrap-yard": true,
        "rustbelt-foundry": true,
      },
      pendingDebtQueue: [
        {
          debtorId: "p1",
          creditorId: "p2",
          amount: 500,
          reason: "rent",
          spaceId: "scrap-yard",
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
    expect(pay.state.ownership["scrap-yard"]).toBe("p2");
    expect(pay.state.ownership["rustbelt-foundry"]).toBe("p2");
    expect(pay.state.players[1]?.cash).toBe(STARTING_CASH + 1);
    expect(pay.state.winnerId).toBe("p2");
    expect(pay.state.phase).toBe("finished");
  });

  it("allows an off-turn debtor to sell houses to raise cash", () => {
    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      // p1's turn; p2 owes from a collect-from-all style debt
      currentTurnIndex: 0,
      phase: "debt_decision",
      ownership: {
        "scrap-yard": "p2",
        "rustbelt-foundry": "p2",
      },
      buildings: {
        "scrap-yard": 1,
        "rustbelt-foundry": 1,
      },
      pendingDebtQueue: [
        {
          debtorId: "p2",
          creditorId: "p1",
          // Above brown group sell refund ($50) so debt remains after one sale.
          amount: 100,
          reason: "card",
        },
      ],
      players: players(state).map((player, index) =>
        index === 1 ? { ...player, cash: 10 } : player,
      ),
    };

    const sell = applyAction(
      state,
      { type: "sell_house", spaceId: "scrap-yard" },
      "p2",
    );
    expect(sell.ok).toBe(true);
    if (!sell.ok) {
      expect(sell.reason).not.toBe("Not your turn");
      return;
    }

    expect(sell.state.buildings["scrap-yard"] ?? 0).toBe(0);
    expect(sell.state.players[1]?.cash).toBe(60);
    expect(sell.state.pendingDebtQueue).toHaveLength(1);
    expect(sell.state.phase).toBe("debt_decision");
    expect(sell.state.players[1]?.bankrupt).toBe(false);
  });

  it("allows an off-turn debtor to mortgage to raise cash", () => {
    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      currentTurnIndex: 0,
      phase: "debt_decision",
      ownership: {
        "scrap-yard": "p2",
        "rustbelt-foundry": "p2",
      },
      pendingDebtQueue: [
        {
          debtorId: "p2",
          creditorId: "p1",
          amount: 50,
          reason: "card",
        },
      ],
      players: players(state).map((player, index) =>
        index === 1 ? { ...player, cash: 10 } : player,
      ),
    };

    const mortgage = applyAction(
      state,
      { type: "mortgage_property", spaceId: "scrap-yard" },
      "p2",
    );
    expect(mortgage.ok).toBe(true);
    if (!mortgage.ok) {
      expect(mortgage.reason).not.toBe("Not your turn");
      return;
    }

    expect(mortgage.state.mortgaged["scrap-yard"]).toBe(true);
    // $10 + $30 mortgage still short of $50 — debt remains unpaid.
    expect(mortgage.state.players[1]?.cash).toBe(10 + 30);
    expect(mortgage.state.pendingDebtQueue).toHaveLength(1);
    expect(mortgage.state.phase).toBe("debt_decision");
    expect(mortgage.state.players[1]?.bankrupt).toBe(false);
  });

  it("auto-settles debt when a mortgage raises enough cash", () => {
    let state = createInitialState(["p1", "p2"]);
    const p1Cash = state.players[0]!.cash;
    state = {
      ...state,
      currentTurnIndex: 0,
      phase: "debt_decision",
      ownership: {
        "scrap-yard": "p2",
        "rustbelt-foundry": "p2",
      },
      pendingDebtQueue: [
        {
          debtorId: "p2",
          creditorId: "p1",
          amount: 40,
          reason: "card",
        },
      ],
      players: players(state).map((player, index) =>
        index === 1 ? { ...player, cash: 10 } : player,
      ),
    };

    const mortgage = applyAction(
      state,
      { type: "mortgage_property", spaceId: "scrap-yard" },
      "p2",
    );
    expect(mortgage.ok).toBe(true);
    if (!mortgage.ok) return;

    // $10 + $30 mortgage covers $40 — debt is paid from proceeds, not kept.
    expect(mortgage.state.mortgaged["scrap-yard"]).toBe(true);
    expect(mortgage.state.pendingDebtQueue).toEqual([]);
    expect(mortgage.state.players[1]?.cash).toBe(0);
    expect(mortgage.state.players[0]?.cash).toBe(p1Cash + 40);
    expect(mortgage.state.phase).not.toBe("debt_decision");
  });

  it("auto-settles debt when selling a house raises enough cash", () => {
    let state = createInitialState(["p1", "p2"]);
    const p1Cash = state.players[0]!.cash;
    state = {
      ...state,
      currentTurnIndex: 0,
      phase: "debt_decision",
      ownership: {
        "scrap-yard": "p2",
        "rustbelt-foundry": "p2",
      },
      buildings: {
        "scrap-yard": 1,
        "rustbelt-foundry": 1,
      },
      pendingDebtQueue: [
        {
          debtorId: "p2",
          creditorId: "p1",
          amount: 30,
          reason: "card",
        },
      ],
      players: players(state).map((player, index) =>
        index === 1 ? { ...player, cash: 5 } : player,
      ),
    };

    const sell = applyAction(
      state,
      { type: "sell_house", spaceId: "scrap-yard" },
      "p2",
    );
    expect(sell.ok).toBe(true);
    if (!sell.ok) return;

    // Brown group sell refund is $50; $5 + $50 covers $30 debt → $25 left.
    expect(sell.state.buildings["scrap-yard"] ?? 0).toBe(0);
    expect(sell.state.pendingDebtQueue).toEqual([]);
    expect(sell.state.players[1]?.cash).toBe(25);
    expect(sell.state.players[0]?.cash).toBe(p1Cash + 30);
    expect(sell.state.phase).not.toBe("debt_decision");
  });

  it("opens salary negotiation when landing on audit by dice", () => {
    vi.spyOn(movement, "rollDice").mockReturnValue([4, 1]);

    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      players: players(state).map((player, index) =>
        index === 0 ? { ...player, position: 5 } : player,
      ),
    };

    const roll = applyAction(state, { type: "roll_dice" }, "p1");
    expect(roll.ok).toBe(true);
    if (!roll.ok) return;

    expect(roll.state.players[0]?.position).toBe(10);
    expect(roll.state.phase).toBe("salary_negotiation");
    expect(roll.state.salaryNegotiation?.playerId).toBe("p1");
  });

  it("applies additive salary raise on successful negotiation roll", () => {
    vi.spyOn(movement, "rollDice").mockReturnValue([5, 6]); // 11

    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      phase: "salary_negotiation",
      salaryNegotiation: {
        playerId: "p1",
        selectedRaisePercent: 25,
        dice: null,
        success: null,
      },
    };

    const roll = applyAction(state, { type: "roll_salary_negotiation" }, "p1");
    expect(roll.ok).toBe(true);
    if (!roll.ok) return;

    expect(roll.state.salaryNegotiation?.success).toBe(true);
    expect(roll.state.players[0]?.salaryRaisePercent).toBe(25);

    const ack = applyAction(
      roll.state,
      { type: "acknowledge_salary_negotiation" },
      "p1",
    );
    expect(ack.ok).toBe(true);
    if (!ack.ok) return;
    expect(ack.state.phase).toBe("turn_end");
    expect(ack.state.salaryNegotiation).toBeNull();
  });

  it.each([
    { raisePercent: 0, expectedSalary: GO_SALARY },
    { raisePercent: 20, expectedSalary: 240 },
  ])(
    "pays PAYDAY salary with $raisePercent% raise (+$expectedSalary)",
    ({ raisePercent, expectedSalary }) => {
      vi.spyOn(movement, "rollDice").mockReturnValue([3, 2]);

      let state = createInitialState(["p1", "p2"]);
      state = {
        ...state,
        players: players(state).map((player, index) =>
          index === 0
            ? { ...player, position: 36, salaryRaisePercent: raisePercent }
            : player,
        ),
      };

      const roll = applyAction(state, { type: "roll_dice" }, "p1");
      expect(roll.ok).toBe(true);
      if (!roll.ok) return;

      expect(roll.state.players[0]?.cash).toBe(STARTING_CASH + expectedSalary);
    },
  );

  it("hides offers that would exceed the 50% salary cap", () => {
    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      phase: "salary_negotiation",
      players: players(state).map((player, index) =>
        index === 0 ? { ...player, salaryRaisePercent: 45 } : player,
      ),
      salaryNegotiation: {
        playerId: "p1",
        selectedRaisePercent: null,
        dice: null,
        success: null,
      },
    };

    const blocked = applyAction(
      state,
      { type: "select_salary_offer", raisePercent: 10 },
      "p1",
    );
    expect(blocked.ok).toBe(false);

    const ok = applyAction(
      state,
      { type: "select_salary_offer", raisePercent: 5 },
      "p1",
    );
    expect(ok.ok).toBe(true);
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
      pendingSpaceId: "the-summit",
      players: players(state).map((player, index) =>
        index === 0 ? { ...player, position: 39, cash: 100 } : player,
      ),
    };

    const buy = applyAction(state, { type: "buy_property" }, "p1");
    expect(buy.ok).toBe(false);
    if (buy.ok) return;

    expect(buy.reason).toBe("Cannot buy this property");
  });

  it("scales railroad rent by number owned", () => {
    vi.spyOn(movement, "rollDice").mockReturnValue([1, 0]);

    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      ownership: {
        "ironclad-freight": "p2",
        "continental-cargo": "p2",
        "harborline-shipping": "p2",
      },
      players: players(state).map((player, index) =>
        index === 0 ? { ...player, position: 4 } : player,
      ),
    };

    const roll = applyAction(state, { type: "roll_dice" }, "p1");
    expect(roll.ok).toBe(true);
    if (!roll.ok) return;

    expect(roll.state.players[0]?.cash).toBe(STARTING_CASH - 100);
    expect(roll.state.players[1]?.cash).toBe(STARTING_CASH + 100);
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

  it("auto-advances turn when current player bankrupts with others remaining", () => {
    let state = createInitialState(["p1", "p2", "p3"]);
    state = {
      ...state,
      ownership: {
        "scrap-yard": "p1",
        "rustbelt-foundry": "p1",
      },
      mortgaged: {
        "scrap-yard": true,
        "rustbelt-foundry": true,
      },
      pendingDebtQueue: [
        {
          debtorId: "p1",
          creditorId: "p2",
          amount: 500,
          reason: "rent",
          spaceId: "scrap-yard",
        },
      ],
      phase: "debt_decision",
      currentTurnIndex: 0,
      players: players(state).map((player, index) =>
        index === 0 ? { ...player, position: 1, cash: 1 } : player,
      ),
    };

    const pay = applyAction(state, { type: "pay_debt" }, "p1");
    expect(pay.ok).toBe(true);
    if (!pay.ok) return;

    expect(pay.state.players[0]?.bankrupt).toBe(true);
    expect(pay.state.winnerId).toBeNull();
    expect(pay.state.phase).toBe("roll");
    expect(pay.state.currentTurnIndex).toBe(1);
    expect(pay.state.players[pay.state.currentTurnIndex]?.playerId).toBe("p2");
  });

  it("allows bankrupt current player to end a stuck turn", () => {
    let state = createInitialState(["p1", "p2", "p3"]);
    state = {
      ...state,
      currentTurnIndex: 0,
      phase: "turn_end",
      players: players(state).map((player, index) =>
        index === 0 ? { ...player, bankrupt: true, cash: 0 } : player,
      ),
    };

    const end = applyAction(state, { type: "end_turn" }, "p1");
    expect(end.ok).toBe(true);
    if (!end.ok) return;

    expect(end.state.currentTurnIndex).toBe(1);
    expect(end.state.phase).toBe("roll");
  });

  it("doubles rent with a full color street and no houses", () => {
    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      ownership: {
        "scrap-yard": "p2",
        "rustbelt-foundry": "p2",
      },
      phase: "turn_end",
      players: players(state).map((player, index) =>
        index === 0 ? { ...player, position: 1 } : player,
      ),
    };

    expect(computeRent(state, getSpace(1), "p2")).toBe(4);
  });

  it("draws a bailout fund card when landing on one", () => {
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

    expect(roll.state.pendingCard?.deck).toBe("bailout_fund");
    expect(roll.state.pendingCard?.playerId).toBe("p1");
    expect(roll.state.phase).toBe("card_decision");
  });

  it("draws a wildcard when landing on one and only the drawer can acknowledge", () => {
    vi.spyOn(movement, "rollDice").mockReturnValue([7, 0]);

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

    expect(roll.state.pendingCard?.deck).toBe("wildcard");
    expect(roll.state.pendingCard?.playerId).toBe("p1");
    expect(roll.state.phase).toBe("card_decision");

    const blocked = applyAction(roll.state, { type: "acknowledge_card" }, "p2");
    expect(blocked.ok).toBe(false);

    const ack = applyAction(roll.state, { type: "acknowledge_card" }, "p1");
    expect(ack.ok).toBe(true);
  });

  it("opens tax_decision after acknowledging go_back onto income tax", () => {
    // wildcard-9 = go_back 3 (index 8). From Chance Row (7) → Income Tax (4).
    vi.spyOn(movement, "rollDice").mockReturnValue([7, 0]);

    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      wildcardDeck: [8, 0, 1, 2],
      players: players(state).map((player, index) =>
        index === 0 ? { ...player, position: 0, cash: STARTING_CASH } : player,
      ),
    };

    const roll = applyAction(state, { type: "roll_dice" }, "p1");
    expect(roll.ok).toBe(true);
    if (!roll.ok) return;

    // Movement waits for Continue — still on the wildcard space.
    expect(roll.state.players[0]?.position).toBe(7);
    expect(roll.state.phase).toBe("card_decision");
    expect(roll.state.taxBribe).toBeNull();

    const ack = applyAction(roll.state, { type: "acknowledge_card" }, "p1");
    expect(ack.ok).toBe(true);
    if (!ack.ok) return;

    expect(ack.state.players[0]?.position).toBe(4);
    expect(ack.state.pendingSpaceId).toBe("income-tax");
    expect(ack.state.phase).toBe("tax_decision");
    expect(ack.state.taxBribe?.caught).toBeNull();

    const pay = applyAction(ack.state, { type: "pay_tax" }, "p1");
    expect(pay.ok).toBe(true);
    if (!pay.ok) return;

    expect(pay.state.vaultPot).toBe(200);
    expect(pay.state.players[0]?.cash).toBe(STARTING_CASH - 200);
  });

  it("draws a bailout fund after acknowledging go_back onto Bailout Fund", () => {
    // From Wildcard (36) go_back 3 → Bailout Fund (33).
    vi.spyOn(movement, "rollDice").mockReturnValue([1, 0]);

    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      wildcardDeck: [8, 0, 1],
      bailoutFundDeck: [15, 0, 1], // bailout-16 collect $10
      players: players(state).map((player, index) =>
        index === 0 ? { ...player, position: 35, cash: STARTING_CASH } : player,
      ),
    };

    const roll = applyAction(state, { type: "roll_dice" }, "p1");
    expect(roll.ok).toBe(true);
    if (!roll.ok) return;

    expect(roll.state.players[0]?.position).toBe(36);
    expect(roll.state.pendingCard?.deck).toBe("wildcard");
    expect(roll.state.phase).toBe("card_decision");

    const ack = applyAction(roll.state, { type: "acknowledge_card" }, "p1");
    expect(ack.ok).toBe(true);
    if (!ack.ok) return;

    expect(ack.state.players[0]?.position).toBe(33);
    expect(ack.state.pendingCard?.deck).toBe("bailout_fund");
    expect(ack.state.phase).toBe("card_decision");
    expect(ack.state.players[0]?.cash).toBe(STARTING_CASH + 10);

    const ackBailout = applyAction(
      ack.state,
      { type: "acknowledge_card" },
      "p1",
    );
    expect(ackBailout.ok).toBe(true);
    if (!ackBailout.ok) return;
    expect(ackBailout.state.phase).toBe("turn_end");
  });

  it.each([
    {
      name: "unowned street → buy_decision",
      ownership: {} as Record<string, string>,
      phase: "buy_decision" as const,
      pendingSpaceId: "discount-depot",
      cashDelta: 0,
      landlordDelta: 0,
    },
    {
      name: "opponent street → rent",
      ownership: { "discount-depot": "p2" },
      phase: "turn_end" as const,
      pendingSpaceId: null as string | null,
      cashDelta: -16,
      landlordDelta: 16,
    },
    {
      name: "own street → turn_end",
      ownership: { "discount-depot": "p1" },
      phase: "turn_end" as const,
      pendingSpaceId: null,
      cashDelta: 0,
      landlordDelta: 0,
    },
  ])(
    "resolves go_back onto Discount Depot ($name)",
    ({ ownership, phase, pendingSpaceId, cashDelta, landlordDelta }) => {
      // From Wildcard (22) go_back 3 → Discount Depot (19).
      vi.spyOn(movement, "rollDice").mockReturnValue([1, 0]);

      let state = createInitialState(["p1", "p2"]);
      state = {
        ...state,
        wildcardDeck: [8, 0, 1],
        ownership,
        players: players(state).map((player, index) =>
          index === 0
            ? { ...player, position: 21, cash: STARTING_CASH }
            : player,
        ),
      };

      const ack = acknowledgeGoBack(state, "p1");
      expect(ack.players[0]?.position).toBe(19);
      expect(ack.phase).toBe(phase);
      if (pendingSpaceId) {
        expect(ack.pendingSpaceId).toBe(pendingSpaceId);
      }
      expect(ack.players[0]?.cash).toBe(STARTING_CASH + cashDelta);
      expect(ack.players[1]?.cash).toBe(STARTING_CASH + landlordDelta);
    },
  );

  it("keeps get-out-of-audit cards out of the deck until returned", () => {
    vi.spyOn(movement, "rollDice").mockReturnValue([7, 0]);

    let state = createInitialState(["p1", "p2"]);
    // wildcard-8 = get out free (index 7) is the only card left — drawing it empties the deck.
    state = {
      ...state,
      wildcardDeck: [7],
      players: players(state).map((player, index) =>
        index === 0 ? { ...player, position: 0 } : player,
      ),
    };

    const roll = applyAction(state, { type: "roll_dice" }, "p1");
    expect(roll.ok).toBe(true);
    if (!roll.ok) return;

    expect(roll.state.auditReleaseHolder.wildcard).toBe("p1");
    expect(roll.state.wildcardDeck).toEqual([]);
    expect(roll.state.wildcardDeck.includes(7)).toBe(false);

    const ack = applyAction(roll.state, { type: "acknowledge_card" }, "p1");
    expect(ack.ok).toBe(true);
    if (!ack.ok) return;

    // Force a reshuffle by landing on wildcard again with an empty deck.
    state = {
      ...ack.state,
      phase: "roll",
      consecutiveDoubles: 0,
      players: players(ack.state).map((player, index) =>
        index === 0 ? { ...player, position: 0 } : player,
      ),
    };

    const reshuffled = applyAction(state, { type: "roll_dice" }, "p1");
    expect(reshuffled.ok).toBe(true);
    if (!reshuffled.ok) return;

    expect(reshuffled.state.auditReleaseHolder.wildcard).toBe("p1");
    expect(reshuffled.state.wildcardDeck.includes(7)).toBe(false);
    // Held card must not reappear as a duplicate draw either.
    expect(reshuffled.state.pendingCard?.cardId).not.toBe("wildcard-8");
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

  it("adds tax payments to the vault pot", () => {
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

    expect(roll.state.phase).toBe("tax_decision");
    expect(roll.state.taxBribe?.taxAmount).toBe(200);
    expect(roll.state.vaultPot).toBe(0);

    const pay = applyAction(roll.state, { type: "pay_tax" }, "p1");
    expect(pay.ok).toBe(true);
    if (!pay.ok) return;

    expect(pay.state.vaultPot).toBe(200);
    expect(pay.state.players[0]?.cash).toBe(STARTING_CASH - 200);
    expect(pay.state.taxBribe).toBeNull();
    expect(pay.state.phase).toBe("turn_end");
  });

  it("lets a successful tax bribe pay half into the vault", () => {
    vi.spyOn(movement, "rollDice").mockReturnValue([1, 0]);
    vi.spyOn(Math, "random").mockReturnValue(0.5);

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

    const bribe = applyAction(roll.state, { type: "attempt_tax_bribe" }, "p1");
    expect(bribe.ok).toBe(true);
    if (!bribe.ok) return;

    expect(bribe.state.vaultPot).toBe(100);
    expect(bribe.state.players[0]?.cash).toBe(STARTING_CASH - 100);
    expect(bribe.state.jail["p1"]).toBeUndefined();
    expect(bribe.state.taxBribe).toBeNull();
    expect(bribe.state.pendingTaxJail).toBeNull();
    expect(bribe.state.lastEvent).toMatchObject({
      type: "tax_bribe",
      playerId: "p1",
      amount: 100,
      caught: false,
    });
    expect(bribe.state.phase).toBe("turn_end");
  });

  it("charges full tax and sends to jail when a bribe is caught", () => {
    vi.spyOn(movement, "rollDice").mockReturnValue([1, 0]);
    vi.spyOn(Math, "random").mockReturnValue(0);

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

    const bribe = applyAction(roll.state, { type: "attempt_tax_bribe" }, "p1");
    expect(bribe.ok).toBe(true);
    if (!bribe.ok) return;

    expect(bribe.state.vaultPot).toBe(200);
    expect(bribe.state.players[0]?.cash).toBe(STARTING_CASH - 200);
    expect(bribe.state.jail["p1"]).toBeDefined();
    expect(bribe.state.players[0]?.position).toBe(10);
    expect(bribe.state.lastEvent).toMatchObject({
      type: "tax_bribe",
      caught: true,
      amount: 200,
    });
    expect(bribe.state.phase).toBe("turn_end");
  });

  it("does not add jail fines to the vault pot", () => {
    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      phase: "jail_decision",
      jail: { p1: { turns: 0 } },
      vaultPot: 40,
      players: players(state).map((player, index) =>
        index === 0 ? { ...player, position: 10 } : player,
      ),
    };

    const fine = applyAction(state, { type: "pay_jail_fine" }, "p1");
    expect(fine.ok).toBe(true);
    if (!fine.ok) return;

    expect(fine.state.vaultPot).toBe(40);
    expect(fine.state.players[0]?.cash).toBe(STARTING_CASH - JAIL_FINE);
    expect(fine.state.jail["p1"]).toBeUndefined();
  });

  it("does not add card fines to the vault pot", () => {
    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      phase: "debt_decision",
      vaultPot: 75,
      pendingDebtQueue: [
        {
          debtorId: "p1",
          creditorId: null,
          amount: 50,
          reason: "card",
        },
      ],
      resumePhase: "turn_end",
      players: players(state).map((player, index) =>
        index === 0 ? { ...player, cash: STARTING_CASH } : player,
      ),
    };

    const pay = applyAction(state, { type: "pay_debt" }, "p1");
    expect(pay.ok).toBe(true);
    if (!pay.ok) return;

    expect(pay.state.vaultPot).toBe(75);
    expect(pay.state.players[0]?.cash).toBe(STARTING_CASH - 50);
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

    expect(roll.state.phase).toBe("tax_decision");

    const pay = applyAction(roll.state, { type: "pay_tax" }, "p1");
    expect(pay.ok).toBe(true);
    if (!pay.ok) return;

    expect(pay.state.phase).toBe("debt_decision");
    expect(pay.state.pendingDebtQueue[0]?.amount).toBe(200);
    expect(pay.state.pendingDebtQueue[0]?.reason).toBe("tax");
  });

  it("jails after paying debt from a failed tax bribe", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);

    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      phase: "tax_decision",
      pendingSpaceId: "income-tax",
      taxBribe: {
        playerId: "p1",
        spaceId: "income-tax",
        taxAmount: 200,
        caught: null,
      },
      players: players(state).map((player, index) =>
        index === 0 ? { ...player, position: 4, cash: 50 } : player,
      ),
    };

    const bribe = applyAction(state, { type: "attempt_tax_bribe" }, "p1");
    expect(bribe.ok).toBe(true);
    if (!bribe.ok) return;

    expect(bribe.state.phase).toBe("debt_decision");
    expect(bribe.state.pendingTaxJail).toBe("p1");
    expect(bribe.state.pendingDebtQueue[0]?.amount).toBe(200);

    state = {
      ...bribe.state,
      players: players(bribe.state).map((player, index) =>
        index === 0 ? { ...player, cash: 200 } : player,
      ),
    };

    const pay = applyAction(state, { type: "pay_debt" }, "p1");
    expect(pay.ok).toBe(true);
    if (!pay.ok) return;

    expect(pay.state.vaultPot).toBe(200);
    expect(pay.state.jail["p1"]).toBeDefined();
    expect(pay.state.players[0]?.position).toBe(10);
    expect(pay.state.pendingTaxJail).toBeNull();
    expect(pay.state.taxBribe).toBeNull();
    expect(pay.state.phase).toBe("turn_end");
  });

  it("borrows against unmortgaged collateral up to the ceiling", () => {
    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      phase: "turn_end",
      ownership: { "scrap-yard": "p1", "rustbelt-foundry": "p1" },
    };

    // mortgage values 30+30 = 60; LTV 1 → limit 60
    const tooMuch = applyAction(
      state,
      { type: "borrow_loan", amount: 61 },
      "p1",
    );
    expect(tooMuch.ok).toBe(false);

    const exact = applyAction(state, { type: "borrow_loan", amount: 60 }, "p1");
    expect(exact.ok).toBe(true);
    if (!exact.ok) return;
    expect(exact.state.loans.p1).toBe(60);

    state = {
      ...state,
      ownership: {
        "scrap-yard": "p1",
        "rustbelt-foundry": "p1",
        "ironclad-freight": "p1",
        "corner-bodega": "p1",
        "laundromat-row": "p1",
        "pawn-shop-plaza": "p1",
      },
      loans: {},
      players: players(state).map((player) => ({
        ...player,
        cash: STARTING_CASH,
      })),
    };
    // prices 60+60+200+100+100+120 = 640; mortgage 320; LTV 1 → limit 320
    const borrow = applyAction(
      state,
      { type: "borrow_loan", amount: 300 },
      "p1",
    );
    expect(borrow.ok).toBe(true);
    if (!borrow.ok) return;

    expect(borrow.state.loans.p1).toBe(300);
    expect(borrow.state.players[0]?.cash).toBe(STARTING_CASH + 300);

    const topUp = applyAction(
      borrow.state,
      { type: "borrow_loan", amount: 20 },
      "p1",
    );
    expect(topUp.ok).toBe(true);
    if (!topUp.ok) return;
    expect(topUp.state.loans.p1).toBe(320);

    const over = applyAction(
      topUp.state,
      { type: "borrow_loan", amount: 1 },
      "p1",
    );
    expect(over.ok).toBe(false);
  });

  it("tops up a single loan and garnishes interest on PAYDAY", () => {
    vi.spyOn(movement, "rollDice").mockReturnValue([2, 1]);

    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      phase: "turn_end",
      ownership: {
        "zenith-tower": "p1",
        "the-summit": "p1",
      },
    };
    // 350+400 → mortgage 175+200=375; LTV 1 → room 375

    const borrow = applyAction(
      state,
      { type: "borrow_loan", amount: 100 },
      "p1",
    );
    expect(borrow.ok).toBe(true);
    if (!borrow.ok) return;

    const more = applyAction(
      borrow.state,
      { type: "borrow_loan", amount: 50 },
      "p1",
    );
    expect(more.ok).toBe(true);
    if (!more.ok) return;
    expect(more.state.loans.p1).toBe(150);

    state = {
      ...more.state,
      phase: "roll",
      players: players(more.state).map((player, index) =>
        index === 0 ? { ...player, position: 38 } : player,
      ),
    };

    const roll = applyAction(state, { type: "roll_dice" }, "p1");
    expect(roll.ok).toBe(true);
    if (!roll.ok) return;

    // position 38 + 3 = 41 → wrap to 1, pass GO; salary 200 - interest 15
    expect(roll.state.players[0]?.position).toBe(1);
    expect(roll.state.loans.p1).toBe(150);
    expect(roll.state.players[0]?.cash).toBe(
      STARTING_CASH + 150 + GO_SALARY - 15,
    );
  });

  it("allows partial loan repayment of any amount", () => {
    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      phase: "turn_end",
      loans: { p1: 200 },
      players: players(state).map((player, index) =>
        index === 0 ? { ...player, cash: STARTING_CASH } : player,
      ),
    };

    const repay = applyAction(state, { type: "repay_loan", amount: 50 }, "p1");
    expect(repay.ok).toBe(true);
    if (!repay.ok) return;

    expect(repay.state.loans.p1).toBe(150);
    expect(repay.state.players[0]?.cash).toBe(STARTING_CASH - 50);

    const clear = applyAction(
      repay.state,
      { type: "repay_loan", amount: 150 },
      "p1",
    );
    expect(clear.ok).toBe(true);
    if (!clear.ok) return;
    expect(clear.state.loans.p1).toBeUndefined();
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
    expect(auction.state.auction?.spaceId).toBe("scrap-yard");
    expect(auction.state.auction?.activeBidderId).toBe("p2");
    expect(getAuctionOrder(auction.state, "p1")).toEqual(["p2", "p3", "p1"]);
  });

  it("allows trading mortgaged properties and charges receiver 10% interest", () => {
    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      ownership: { "scrap-yard": "p1" },
      mortgaged: { "scrap-yard": true },
      phase: "turn_end",
    };

    const propose = applyAction(
      state,
      {
        type: "propose_trade",
        toPlayerId: "p2",
        offerCash: 0,
        requestCash: 10,
        offerProperties: ["scrap-yard"],
        requestProperties: [],
        offerAuditRelease: { wildcard: false, bailout_fund: false },
        requestAuditRelease: { wildcard: false, bailout_fund: false },
      },
      "p1",
    );
    expect(propose.ok).toBe(true);
    if (!propose.ok) return;

    const accept = applyAction(propose.state, { type: "accept_trade" }, "p2");
    expect(accept.ok).toBe(true);
    if (!accept.ok) return;

    expect(accept.state.ownership["scrap-yard"]).toBe("p2");
    expect(accept.state.mortgaged["scrap-yard"]).toBe(true);
    expect(accept.state.vaultPot).toBe(0);
    expect(accept.state.players[1]?.cash).toBe(STARTING_CASH - 13);
  });

  it("sets tradeDraft when drafting a trade and clears it on cancel or propose", () => {
    let state = createInitialState(["p1", "p2"]);
    state = { ...state, phase: "turn_end" };

    const draft = applyAction(
      state,
      { type: "draft_trade", toPlayerId: "p2" },
      "p1",
    );
    expect(draft.ok).toBe(true);
    if (!draft.ok) return;
    expect(draft.state.tradeDraft).toEqual({
      fromPlayerId: "p1",
      toPlayerId: "p2",
      isCounter: false,
    });

    const cancel = applyAction(draft.state, { type: "cancel_trade" }, "p1");
    expect(cancel.ok).toBe(true);
    if (!cancel.ok) return;
    expect(cancel.state.tradeDraft).toBeNull();

    const draftAgain = applyAction(
      state,
      { type: "draft_trade", toPlayerId: "p2" },
      "p1",
    );
    expect(draftAgain.ok).toBe(true);
    if (!draftAgain.ok) return;

    const propose = applyAction(
      draftAgain.state,
      {
        type: "propose_trade",
        toPlayerId: "p2",
        offerCash: 50,
        requestCash: 10,
        offerProperties: [],
        requestProperties: [],
        offerAuditRelease: { wildcard: false, bailout_fund: false },
        requestAuditRelease: { wildcard: false, bailout_fund: false },
      },
      "p1",
    );
    expect(propose.ok).toBe(true);
    if (!propose.ok) return;
    expect(propose.state.tradeDraft).toBeNull();
    expect(propose.state.pendingTrade?.fromCash).toBe(50);
  });

  it("lets the recipient counter a pending trade and send a new offer", () => {
    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      phase: "turn_end",
      ownership: { "scrap-yard": "p1", "corner-bodega": "p2" },
    };

    const propose = applyAction(
      state,
      {
        type: "propose_trade",
        toPlayerId: "p2",
        offerCash: 50,
        requestCash: 10,
        offerProperties: ["scrap-yard"],
        requestProperties: [],
        offerAuditRelease: { wildcard: false, bailout_fund: false },
        requestAuditRelease: { wildcard: false, bailout_fund: false },
      },
      "p1",
    );
    expect(propose.ok).toBe(true);
    if (!propose.ok) return;

    const blocked = applyAction(propose.state, { type: "counter_offer" }, "p1");
    expect(blocked.ok).toBe(false);

    const counter = applyAction(propose.state, { type: "counter_offer" }, "p2");
    expect(counter.ok).toBe(true);
    if (!counter.ok) return;
    expect(counter.state.pendingTrade).toBeNull();
    expect(counter.state.tradeDraft).toEqual({
      fromPlayerId: "p2",
      toPlayerId: "p1",
      isCounter: true,
    });

    expect(counter.state.lastActionType).toBe("counter_offer");

    const send = applyAction(
      counter.state,
      {
        type: "propose_trade",
        toPlayerId: "p1",
        offerCash: 0,
        requestCash: 100,
        offerProperties: ["corner-bodega"],
        requestProperties: ["scrap-yard"],
        offerAuditRelease: { wildcard: false, bailout_fund: false },
        requestAuditRelease: { wildcard: false, bailout_fund: false },
      },
      "p2",
    );
    expect(send.ok).toBe(true);
    if (!send.ok) return;
    expect(send.state.tradeDraft).toBeNull();
    expect(send.state.pendingTrade).toEqual({
      fromPlayerId: "p2",
      toPlayerId: "p1",
      fromCash: 0,
      toCash: 100,
      fromProperties: ["corner-bodega"],
      toProperties: ["scrap-yard"],
      fromAuditRelease: { wildcard: false, bailout_fund: false },
      toAuditRelease: { wildcard: false, bailout_fund: false },
    });

    const cancelDraft = applyAction(
      counter.state,
      { type: "cancel_trade" },
      "p1",
    );
    expect(cancelDraft.ok).toBe(true);
    if (!cancelDraft.ok) return;
    expect(cancelDraft.state.tradeDraft).toBeNull();
    expect(cancelDraft.state.pendingTrade).toBeNull();
  });

  it("transfers jail cards in a trade", () => {
    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      phase: "turn_end",
      auditReleaseHolder: { wildcard: "p1", bailout_fund: null },
    };

    const propose = applyAction(
      state,
      {
        type: "propose_trade",
        toPlayerId: "p2",
        offerCash: 0,
        requestCash: 10,
        offerProperties: [],
        requestProperties: [],
        offerAuditRelease: { wildcard: true, bailout_fund: false },
        requestAuditRelease: { wildcard: false, bailout_fund: false },
      },
      "p1",
    );
    expect(propose.ok).toBe(true);
    if (!propose.ok) return;

    const accept = applyAction(propose.state, { type: "accept_trade" }, "p2");
    expect(accept.ok).toBe(true);
    if (!accept.ok) return;

    expect(accept.state.auditReleaseHolder.wildcard).toBe("p2");
    expect(accept.state.auditReleaseHolder.bailout_fund).toBeNull();
  });

  it("rejects one-sided trades", () => {
    let state = createInitialState(["p1", "p2"]);
    state = { ...state, phase: "turn_end" };

    const gift = applyAction(
      state,
      {
        type: "propose_trade",
        toPlayerId: "p2",
        offerCash: 250,
        requestCash: 0,
        offerProperties: [],
        requestProperties: [],
        offerAuditRelease: { wildcard: false, bailout_fund: false },
        requestAuditRelease: { wildcard: false, bailout_fund: false },
      },
      "p1",
    );
    expect(gift.ok).toBe(false);
    if (gift.ok) return;
    expect(gift.reason).toMatch(/Both players must offer something/);
  });

  it("reopens the proposer's trade draft when the recipient rejects", () => {
    let state = createInitialState(["p1", "p2"]);
    state = { ...state, phase: "turn_end" };

    const propose = applyAction(
      state,
      {
        type: "propose_trade",
        toPlayerId: "p2",
        offerCash: 50,
        requestCash: 10,
        offerProperties: [],
        requestProperties: [],
        offerAuditRelease: { wildcard: false, bailout_fund: false },
        requestAuditRelease: { wildcard: false, bailout_fund: false },
      },
      "p1",
    );
    expect(propose.ok).toBe(true);
    if (!propose.ok) return;

    const reject = applyAction(propose.state, { type: "reject_trade" }, "p2");
    expect(reject.ok).toBe(true);
    if (!reject.ok) return;
    expect(reject.state.pendingTrade).toBeNull();
    expect(reject.state.tradeDraft).toMatchObject({
      fromPlayerId: "p1",
      toPlayerId: "p2",
      isCounter: false,
      prefilled: {
        toPlayerId: "p2",
        fromCash: 50,
        toCash: 10,
      },
    });
  });

  it("returns a used jail card to the bottom of the deck", () => {
    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      phase: "jail_decision",
      jail: { p1: { turns: 1 } },
      auditReleaseHolder: { wildcard: "p1", bailout_fund: null },
      wildcardDeck: [1, 2, 3],
      players: players(state).map((player, index) =>
        index === 0 ? { ...player, position: 10 } : player,
      ),
    };

    const use = applyAction(
      state,
      { type: "use_audit_card", deck: "wildcard" },
      "p1",
    );
    expect(use.ok).toBe(true);
    if (!use.ok) return;

    expect(use.state.wildcardDeck).toEqual([1, 2, 3, 7]);
    expect(use.state.auditReleaseHolder.wildcard).toBeNull();
    expect(use.state.phase).toBe("roll");
  });

  it("queues collect_from_all debts for each player", () => {
    let state = createInitialState(["p1", "p2", "p3"]);
    state = {
      ...state,
      phase: "debt_decision",
      pendingCard: {
        deck: "bailout_fund",
        cardId: "cc-7",
        text: "Grand Opera opening",
        playerId: "p1",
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
        spaceId: "scrap-yard",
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
    expect(pass.state.ownership["scrap-yard"]).toBeUndefined();
  });

  it("does not grant an extra roll after landing on go_to_audit with doubles", () => {
    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      phase: "roll",
      players: players(state).map((player, index) =>
        index === 0 ? { ...player, position: 24 } : player,
      ),
    };

    vi.spyOn(movement, "rollDice").mockReturnValue([3, 3]);

    const roll = applyAction(state, { type: "roll_dice" }, "p1");
    expect(roll.ok).toBe(true);
    if (!roll.ok) return;

    expect(roll.state.jail["p1"]).toBeDefined();
    expect(roll.state.phase).toBe("turn_end");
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

  it("bankrupts on jail fine debt when player has no assets to sell", () => {
    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      phase: "debt_decision",
      jail: { p1: { turns: 0 } },
      pendingDebtQueue: [
        {
          debtorId: "p1",
          creditorId: null,
          amount: JAIL_FINE,
          reason: "jail",
        },
      ],
      resumePhase: "roll",
      players: players(state).map((player, index) =>
        index === 0 ? { ...player, position: 10, cash: 10 } : player,
      ),
    };

    const pay = applyAction(state, { type: "pay_debt" }, "p1");
    expect(pay.ok).toBe(true);
    if (!pay.ok) return;

    expect(pay.state.players[0]?.bankrupt).toBe(true);
    expect(pay.state.winnerId).toBe("p2");
    expect(pay.state.phase).toBe("finished");
  });

  it("robs 10% of cash on The Vault when the robbery roll hits", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    vi.spyOn(movement, "rollDice").mockReturnValue([1, 0]);

    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      vaultPot: 25,
      players: players(state).map((player, index) =>
        index === 0 ? { ...player, position: 19, cash: 1000 } : player,
      ),
    };

    const roll = applyAction(state, { type: "roll_dice" }, "p1");
    expect(roll.ok).toBe(true);
    if (!roll.ok) return;

    expect(roll.state.players[0]?.cash).toBe(900);
    expect(roll.state.vaultPot).toBe(25);
    expect(roll.state.lastEvent).toMatchObject({
      type: "vault_robbery",
      playerId: "p1",
      amount: 100,
    });
    expect(roll.state.eventSeq).toBe(1);
    expect(roll.state.phase).toBe("turn_end");
  });

  it("collects The Vault pot when the robbery roll misses", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.9);
    vi.spyOn(movement, "rollDice").mockReturnValue([1, 0]);

    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      vaultPot: 200,
      players: players(state).map((player, index) =>
        index === 0 ? { ...player, position: 19, cash: 1000 } : player,
      ),
    };

    const roll = applyAction(state, { type: "roll_dice" }, "p1");
    expect(roll.ok).toBe(true);
    if (!roll.ok) return;

    expect(roll.state.players[0]?.cash).toBe(1200);
    expect(roll.state.vaultPot).toBe(0);
    expect(roll.state.eventSeq).toBe(0);
    expect(roll.state.phase).toBe("turn_end");
  });

  it("starts GO race after acknowledging a card that advances to PAYDAY", () => {
    vi.spyOn(movement, "rollDice").mockReturnValue([7, 0]);

    const now = 5_000_000;
    vi.spyOn(Date, "now").mockReturnValue(now);

    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      wildcardDeck: [0, 1, 2, 3],
      players: players(state).map((player, index) =>
        index === 0 ? { ...player, position: 0, cash: STARTING_CASH } : player,
      ),
    };

    const roll = applyAction(state, { type: "roll_dice" }, "p1");
    expect(roll.ok).toBe(true);
    if (!roll.ok) return;

    expect(roll.state.phase).toBe("card_decision");
    expect(roll.state.players[0]?.position).toBe(7);
    expect(roll.state.players[0]?.cash).toBe(STARTING_CASH);
    expect(roll.state.goRace).toBeNull();

    const ack = applyAction(roll.state, { type: "acknowledge_card" }, "p1");
    expect(ack.ok).toBe(true);
    if (!ack.ok) return;

    expect(ack.state.players[0]?.position).toBe(0);
    expect(ack.state.players[0]?.cash).toBe(STARTING_CASH + GO_SALARY);
    expect(ack.state.phase).toBe("go_race_betting");
    expect(ack.state.goRace?.landingPlayerId).toBe("p1");
    expect(ack.state.goRace?.stage).toBe("betting");
    expect(ack.state.goRace?.bettingDeadlineMs).toBe(now + GO_RACE_BETTING_MS);
    expect(ack.state.pendingCard).toBeNull();
  });

  it("treats early finish_go_race as a no-op instead of failing", () => {
    const now = 1_000_000;
    vi.spyOn(Date, "now").mockReturnValue(now);

    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      phase: "go_race",
      goRace: {
        landingPlayerId: "p1",
        stage: "racing",
        bets: { p1: { color: "red", amount: 10 } },
        winnerColor: "red",
        bettingDeadlineMs: now - 20_000,
        raceStartedAtMs: now - 1_000,
      },
    };

    const early = applyAction(state, { type: "finish_go_race" }, "p1");
    expect(early.ok).toBe(true);
    if (!early.ok) return;

    expect(early.state.phase).toBe("go_race");
    expect(early.state.goRace).not.toBeNull();
  });

  it("starts GO race betting when landing on GO", () => {
    vi.spyOn(movement, "rollDice").mockReturnValue([1, 0]);

    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      players: players(state).map((player, index) =>
        index === 0 ? { ...player, position: 39 } : player,
      ),
    };

    const roll = applyAction(state, { type: "roll_dice" }, "p1");
    expect(roll.ok).toBe(true);
    if (!roll.ok) return;

    expect(roll.state.phase).toBe("go_race_betting");
    expect(roll.state.goRace?.landingPlayerId).toBe("p1");
    expect(roll.state.goRace?.stage).toBe("betting");
  });

  it("records bets, runs the race, and pays winners 2×", () => {
    const bettingDeadlineMs = Date.now() + 60_000;

    let state = createInitialState(["p1", "p2", "p3"]);
    state = {
      ...state,
      turnNumber: 3,
      phase: "go_race_betting",
      goRace: {
        landingPlayerId: "p1",
        stage: "betting",
        bets: {},
        winnerColor: null,
        bettingDeadlineMs,
        raceStartedAtMs: null,
      },
      players: players(state).map((player) => ({
        ...player,
        cash: 500,
      })),
    };

    const expectedWinner = pickRaceWinner(state);

    const bet1 = applyAction(
      state,
      { type: "place_race_bet", color: "red", amount: 10 },
      "p1",
    );
    expect(bet1.ok).toBe(true);
    if (!bet1.ok) return;

    const bet2 = applyAction(
      bet1.state,
      { type: "place_race_bet", color: "blue", amount: 20 },
      "p2",
    );
    expect(bet2.ok).toBe(true);
    if (!bet2.ok) return;

    const pass = applyAction(bet2.state, { type: "pass_race_bet" }, "p3");
    expect(pass.ok).toBe(true);
    if (!pass.ok) return;

    expect(pass.state.phase).toBe("go_race");
    expect(pass.state.goRace?.winnerColor).toBe(expectedWinner);
    expect(pass.state.lastEvent?.type).toBe("go_race_started");
    expect(pass.state.eventSeq).toBe(1);

    const raceStartedAt = pass.state.goRace?.raceStartedAtMs ?? 0;
    vi.spyOn(Date, "now").mockReturnValue(raceStartedAt + GO_RACE_DURATION_MS);

    const finish = applyAction(pass.state, { type: "finish_go_race" }, "p2");
    expect(finish.ok).toBe(true);
    if (!finish.ok) return;

    expect(finish.state.phase).toBe("turn_end");
    expect(finish.state.goRace).toBeNull();
    expect(finish.state.players[0]?.cash).toBe(
      expectedWinner === "red" ? 500 - 10 + 20 : 500 - 10,
    );
    expect(finish.state.players[1]?.cash).toBe(
      expectedWinner === "blue" ? 500 - 20 + 40 : 500 - 20,
    );
    expect(finish.state.lastEvent?.type).toBe("go_race_finished");
    expect(finish.state.lastEvent?.winnerColor).toBe(expectedWinner);
    expect(finish.state.lastEvent?.raceBets).toEqual({
      p1: { color: "red", amount: 10 },
      p2: { color: "blue", amount: 20 },
      p3: "passed",
    });
    expect(finish.state.eventSeq).toBe(2);

    const again = applyAction(finish.state, { type: "finish_go_race" }, "p2");
    expect(again.ok).toBe(true);
    if (!again.ok) return;

    expect(again.state).toEqual(finish.state);
  });

  it("auto-resolves stale GO race phases on reconcile", () => {
    const now = 1_000_000;
    vi.spyOn(Date, "now").mockReturnValue(now);

    let state = createInitialState(["p1", "p2"]);
    state = {
      ...state,
      phase: "go_race",
      goRace: {
        landingPlayerId: "p1",
        stage: "racing",
        bets: { p1: { color: "red", amount: 10 } },
        winnerColor: "red",
        bettingDeadlineMs: now - 20_000,
        raceStartedAtMs: now - GO_RACE_DURATION_MS,
      },
      players: players(state).map((player, index) =>
        index === 0 ? { ...player, cash: 490 } : player,
      ),
    };

    const resolved = resolveStaleGoRace(state, now);

    expect(resolved.phase).toBe("turn_end");
    expect(resolved.goRace).toBeNull();
    expect(resolved.players[0]?.cash).toBe(510);
  });
});
