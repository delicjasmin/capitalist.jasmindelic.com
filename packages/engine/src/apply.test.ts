import { afterEach, describe, expect, it, vi } from "vitest";
import { GO_SALARY, STARTING_CASH } from "@repo/shared";
import type { GameState } from "@repo/types";
import { applyAction, createInitialState } from "./apply";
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
  });

  it("rejects invalid player counts", () => {
    expect(() => createInitialState(["p1"])).toThrow();
    expect(() => createInitialState(["p1", "p2", "p3", "p4", "p5", "p6", "p7"])).toThrow();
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

  it("ends the game when rent bankrupts the last opponent", () => {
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

    expect(roll.state.players[0]?.bankrupt).toBe(true);
    expect(roll.state.winnerId).toBe("p2");
    expect(roll.state.phase).toBe("finished");
    expect(roll.state.ownership["mediterranean-avenue"]).toBe("p2");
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
});
