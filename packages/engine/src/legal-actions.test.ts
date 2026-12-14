import { describe, expect, it } from "vitest";
import { createInitialState } from "./state";
import { getRequiredActorIds, listLegalActions } from "./legal-actions";

describe("listLegalActions", () => {
  it("allows rolling for the current player", () => {
    const state = createInitialState(["a", "b"]);
    expect(getRequiredActorIds(state)).toEqual(["a"]);
    expect(listLegalActions(state, "a")).toContainEqual({ type: "roll_dice" });
    expect(listLegalActions(state, "b")).toEqual([]);
  });

  it("lists pay_jail_fine when the fine would put the player in debt", () => {
    const state = createInitialState(["a", "b"]);
    state.phase = "jail_decision";
    state.jail = { a: { turns: 3 } };
    state.players[0] = { ...state.players[0]!, cash: 10 };
    const types = listLegalActions(state, "a").map((action) => action.type);
    expect(types).toContain("pay_jail_fine");
    expect(types).not.toContain("roll_dice");
  });

  it("does not list loan repayment during debt", () => {
    const state = createInitialState(["a", "b"]);
    state.phase = "debt_decision";
    state.loans = { a: 100 };
    state.pendingDebtQueue = [
      {
        debtorId: "a",
        creditorId: null,
        amount: 40,
        reason: "rent",
      },
    ];
    state.players[0] = { ...state.players[0]!, cash: 80 };
    const types = listLegalActions(state, "a").map((action) => action.type);
    expect(types).not.toContain("repay_loan");
    expect(types).toContain("pay_debt");
  });

  it("lists buy options in buy_decision", () => {
    const state = createInitialState(["a", "b"]);
    state.phase = "buy_decision";
    state.pendingSpaceId = "scrap-yard";
    state.players[0] = { ...state.players[0]!, position: 1, cash: 1500 };
    const actions = listLegalActions(state, "a");
    expect(actions.map((a) => a.type)).toEqual(
      expect.arrayContaining(["buy_property", "start_auction", "pass_property"]),
    );
  });
});
