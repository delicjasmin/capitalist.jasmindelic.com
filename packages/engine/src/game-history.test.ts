import { describe, expect, it } from "vitest";
import { GO_SALARY } from "@repo/shared";
import {
  appendHistory,
  historyEntriesFromDiff,
  type HistorySnapshot,
} from "./game-history";
import {
  baseSnapshot,
  historyPlayerNames,
  minimalState,
} from "./test-helpers";

const names = historyPlayerNames;

const twoPlayers = [
  {
    playerId: "a",
    seat: 0,
    cash: 1500,
    position: 0,
    bankrupt: false,
  },
  {
    playerId: "b",
    seat: 1,
    cash: 1500,
    position: 0,
    bankrupt: false,
  },
] as const;

describe("historyEntriesFromDiff", () => {
  it("records a property purchase", () => {
    const prev = baseSnapshot();
    const next = minimalState({
      players: [
        { ...twoPlayers[0], cash: 1440, position: 1 },
        twoPlayers[1],
      ],
      ownership: { "scrap-yard": "a" },
      lastActionType: "buy_property",
      phase: "turn_end",
    });

    const entries = historyEntriesFromDiff(prev, next, names, 1);
    expect(entries.some((e) => e.text.includes("Alice bought"))).toBe(true);
  });

  it("records passing on an unowned property", () => {
    const prev = baseSnapshot({
      pendingSpaceId: "scrap-yard",
      currentTurnPlayerId: "a",
    });
    const next = minimalState({
      players: [
        { ...twoPlayers[0], position: 1 },
        twoPlayers[1],
      ],
      pendingSpaceId: null,
      lastActionType: "pass_property",
      phase: "turn_end",
    });

    const entries = historyEntriesFromDiff(prev, next, names, 16);
    expect(
      entries.some((e) => e.text === "Alice passed on buying Scrap Yard"),
    ).toBe(true);
  });

  it("does not record bankruptcy asset transfers as purchases", () => {
    const prev = baseSnapshot({
      ownership: { "scrap-yard": "a", "rustbelt-foundry": "a" },
      cash: { a: 0, b: 1500 },
      bankrupt: { a: false, b: false },
    });
    const next = minimalState({
      players: [
        { ...twoPlayers[0], cash: 0, position: 1, bankrupt: true },
        twoPlayers[1],
      ],
      ownership: { "scrap-yard": "b", "rustbelt-foundry": "b" },
      lastActionType: "pay_debt",
      phase: "turn_end",
    });

    const entries = historyEntriesFromDiff(prev, next, names, 17);
    expect(entries.some((e) => e.text === "Alice went bankrupt")).toBe(true);
    expect(entries.some((e) => e.text.includes("bought"))).toBe(false);
    expect(
      entries.some((e) => e.text.includes("won") && e.text.includes("auction")),
    ).toBe(false);
  });

  it("records leaving jail with an Audit release card", () => {
    const prev = baseSnapshot({
      jailed: { a: true, b: false },
      currentTurnPlayerId: "a",
    });
    const next = minimalState({
      players: [
        { ...twoPlayers[0], position: 10 },
        twoPlayers[1],
      ],
      jail: {},
      lastActionType: "use_audit_card",
      phase: "roll",
    });

    const entries = historyEntriesFromDiff(prev, next, names, 18);
    expect(
      entries.some(
        (e) => e.text === "Alice used an Audit release card and left jail",
      ),
    ).toBe(true);
    expect(entries.some((e) => e.text.includes("paid $"))).toBe(false);
  });

  it("records paying a jail fine via lastActionType", () => {
    const prev = baseSnapshot({
      jailed: { a: true, b: false },
      cash: { a: 1500, b: 1500 },
      currentTurnPlayerId: "a",
    });
    const next = minimalState({
      players: [
        { ...twoPlayers[0], cash: 1450, position: 10 },
        twoPlayers[1],
      ],
      jail: {},
      lastActionType: "pay_jail_fine",
      phase: "roll",
    });

    const entries = historyEntriesFromDiff(prev, next, names, 19);
    expect(
      entries.some((e) => e.text === "Alice paid $50 to leave jail"),
    ).toBe(true);
  });

  it("records rent between players", () => {
    const prev = baseSnapshot({
      ownership: { "scrap-yard": "b" },
    });
    const next = minimalState({
      players: [
        { ...twoPlayers[0], cash: 1498, position: 1 },
        { ...twoPlayers[1], cash: 1502 },
      ],
      ownership: { "scrap-yard": "b" },
    });

    const entries = historyEntriesFromDiff(prev, next, names, 2);
    expect(
      entries.some(
        (e) => e.text === "Alice paid $2 rent on Scrap Yard to Bob",
      ),
    ).toBe(true);
  });

  it("records card draw", () => {
    const prev = baseSnapshot();
    const next = minimalState({
      players: [
        { ...twoPlayers[0], position: 7 },
        twoPlayers[1],
      ],
      phase: "card_decision",
      pendingCard: {
        deck: "wildcard",
        cardId: "w1",
        text: "Collect $50",
        playerId: "a",
      },
    });

    const entries = historyEntriesFromDiff(prev, next, names, 3);
    expect(
      entries.some(
        (e) =>
          e.text ===
          "Alice landed on Wildcard and drew a Wildcard: Collect $50",
      ),
    ).toBe(true);
    expect(entries.filter((e) => e.text.includes("landed on")).length).toBe(1);
  });

  it("records card draw before card-caused payment in the same update", () => {
    const prev = baseSnapshot({
      positions: { a: 0, b: 0 },
      cash: { a: 1500, b: 1500 },
    });
    const next = minimalState({
      players: [
        { ...twoPlayers[0], cash: 1450, position: 7 },
        { ...twoPlayers[1], cash: 1550 },
      ],
      phase: "card_decision",
      pendingCard: {
        deck: "wildcard",
        cardId: "wildcard-15",
        text: "You're elected Chair of the Board. Pay each player $50.",
        playerId: "a",
      },
    });

    const entries = historyEntriesFromDiff(prev, next, names, 3);
    const cardIndex = entries.findIndex((e) =>
      e.text.includes("drew a Wildcard"),
    );
    const payIndex = entries.findIndex((e) =>
      e.text.includes("paid $50 to Bob"),
    );
    expect(cardIndex).toBeGreaterThanOrEqual(0);
    expect(payIndex).toBeGreaterThan(cardIndex);
    expect(entries[cardIndex]?.text).toBe(
      "Alice landed on Wildcard and drew a Wildcard: You're elected Chair of the Board. Pay each player $50.",
    );
  });

  it("records the final race bet before GO Grand Prix started", () => {
    const prev = baseSnapshot({
      goRaceBets: {
        a: { color: "blue", amount: 10 },
        b: { color: "red", amount: 10 },
      },
      eventSeq: 0,
      phase: "go_race_betting",
    });
    const next = minimalState({
      players: [
        { ...twoPlayers[0], cash: 1490 },
        { ...twoPlayers[1], cash: 1490, position: 5 },
        {
          playerId: "c",
          seat: 2,
          cash: 1490,
          position: 8,
          bankrupt: false,
        },
      ],
      phase: "go_race",
      goRace: {
        landingPlayerId: "a",
        stage: "racing",
        bets: {
          a: { color: "blue", amount: 10 },
          b: { color: "red", amount: 10 },
          c: { color: "green", amount: 10 },
        },
        winnerColor: "red",
        bettingDeadlineMs: Date.now(),
        raceStartedAtMs: Date.now(),
      },
      eventSeq: 1,
      lastEvent: {
        seq: 1,
        type: "go_race_started",
        winnerColor: "red",
      },
    });

    const threeNames = new Map([
      ["a", "Alice"],
      ["b", "Bob"],
      ["c", "Carol"],
    ]);
    const entries = historyEntriesFromDiff(prev, next, threeNames, 14);
    const betIndex = entries.findIndex((e) =>
      e.text.includes("Carol bet $10 on Green"),
    );
    const startedIndex = entries.findIndex(
      (e) => e.text === "GO Grand Prix started",
    );
    expect(betIndex).toBeGreaterThanOrEqual(0);
    expect(startedIndex).toBeGreaterThan(betIndex);
  });

  it("records auction win", () => {
    const prev = baseSnapshot({
      auctionActive: true,
      auctionSpaceId: "scrap-yard",
      cash: { a: 1500, b: 1400 },
    });
    const next = minimalState({
      players: [
        { ...twoPlayers[0], position: 1 },
        { ...twoPlayers[1], cash: 1400 },
      ],
      ownership: { "scrap-yard": "b" },
      phase: "turn_end",
    });

    const entries = historyEntriesFromDiff(prev, next, names, 4);
    expect(
      entries.some(
        (e) => e.text.includes("Bob won") && e.text.includes("auction"),
      ),
    ).toBe(true);
  });

  it.each([
    {
      name: "passing PAYDAY and collecting salary",
      prev: {
        positions: { a: 36, b: 0 },
        cash: { a: 1500, b: 1500 },
      } satisfies Partial<HistorySnapshot>,
      next: {
        players: [
          {
            ...twoPlayers[0],
            cash: 1500 + GO_SALARY,
            position: 2,
          },
          twoPlayers[1],
        ],
        phase: "turn_end" as const,
      },
      expectPayday: true,
      expectLanding: null as string | null,
    },
    {
      name: "PAYDAY salary when a card advance wraps past Start",
      prev: {
        positions: { a: 30, b: 0 },
        cash: { a: 1500, b: 1500 },
      },
      next: {
        players: [
          {
            ...twoPlayers[0],
            cash: 1500 + GO_SALARY,
            position: 24,
          },
          twoPlayers[1],
        ],
        phase: "buy_decision" as const,
        pendingSpaceId: "ironclad-insurance",
      },
      expectPayday: true,
      expectLanding: null,
    },
    {
      name: "no PAYDAY salary for go_back without wrapping pay",
      prev: {
        positions: { a: 10, b: 0 },
        cash: { a: 1500, b: 1500 },
      },
      next: {
        players: [
          { ...twoPlayers[0], position: 7 },
          twoPlayers[1],
        ],
        phase: "turn_end" as const,
      },
      expectPayday: false,
      expectLanding: null,
    },
    {
      name: "no PAYDAY salary when sent to jail",
      prev: {
        positions: { a: 30, b: 0 },
        cash: { a: 1500, b: 1500 },
      },
      next: {
        players: [
          { ...twoPlayers[0], position: 10 },
          twoPlayers[1],
        ],
        jail: { a: { turns: 0 } },
        phase: "turn_end" as const,
      },
      expectPayday: false,
      expectLanding: null,
    },
    {
      name: "PAYDAY and landing in the same roll",
      prev: {
        positions: { a: 36, b: 0 },
        cash: { a: 1500, b: 1500 },
      },
      next: {
        players: [
          {
            ...twoPlayers[0],
            cash: 1500 + GO_SALARY,
            position: 2,
          },
          twoPlayers[1],
        ],
        phase: "buy_decision" as const,
        pendingSpaceId: "bailout-fund-1",
        lastDiceRoll: [3, 5] as [number, number],
      },
      expectPayday: true,
      expectLanding: "landed on Bailout Fund",
    },
  ])("$name", ({ prev, next, expectPayday, expectLanding }) => {
    const entries = historyEntriesFromDiff(
      baseSnapshot(prev),
      minimalState(next),
      names,
      5,
    );
    expect(entries.some((e) => e.text.includes("passed PAYDAY"))).toBe(
      expectPayday,
    );
    if (expectPayday) {
      expect(
        entries.some(
          (e) =>
            e.text === `Alice passed PAYDAY and collected $${GO_SALARY}`,
        ),
      ).toBe(true);
    }
    if (expectLanding) {
      expect(entries.some((e) => e.text.includes(expectLanding))).toBe(true);
    }
  });

  it("records vault robbery from game event", () => {
    const prev = baseSnapshot({ vaultPot: 100 });
    const next = minimalState({
      players: [
        { ...twoPlayers[0], cash: 1380, position: 20 },
        twoPlayers[1],
      ],
      vaultPot: 100,
      eventSeq: 1,
      lastEvent: {
        seq: 1,
        type: "vault_robbery",
        playerId: "a",
        amount: 120,
      },
    });

    const entries = historyEntriesFromDiff(prev, next, names, 10);
    expect(
      entries.some((e) => e.text === "Alice was robbed of $120 at The Vault"),
    ).toBe(true);
  });

  it("records GO race bet and finish payouts", () => {
    const prev = baseSnapshot({
      goRaceBets: { a: { color: "red", amount: 10 } },
      eventSeq: 1,
    });
    const next = minimalState({
      players: [
        { ...twoPlayers[0], cash: 1520 },
        { ...twoPlayers[1], cash: 1480, position: 5 },
      ],
      phase: "turn_end",
      eventSeq: 2,
      lastEvent: {
        seq: 2,
        type: "go_race_finished",
        winnerColor: "red",
        raceBets: {
          a: { color: "red", amount: 10 },
          b: { color: "blue", amount: 20 },
        },
      },
    });

    const entries = historyEntriesFromDiff(prev, next, names, 11);
    expect(entries.some((e) => e.text === "Red won the GO Grand Prix")).toBe(
      true,
    );
    expect(
      entries.some(
        (e) => e.text === "Alice won $10 on GO Grand Prix (bet on Red)",
      ),
    ).toBe(true);
    expect(
      entries.some(
        (e) => e.text === "Bob lost $20 on GO Grand Prix (bet on Blue)",
      ),
    ).toBe(true);
  });

  it("records trade completion without individual purchase lines", () => {
    const prev = baseSnapshot({
      ownership: { "scrap-yard": "a" },
      pendingTradeFrom: "a",
      pendingTradeTo: "b",
    });
    const next = minimalState({
      players: [...twoPlayers],
      ownership: { "scrap-yard": "b" },
      pendingTrade: null,
      lastActionType: "accept_trade",
      phase: "turn_end",
    });

    const entries = historyEntriesFromDiff(prev, next, names, 12);
    expect(
      entries.some((e) => e.text === "Alice and Bob completed a trade"),
    ).toBe(true);
    expect(entries.some((e) => e.text.includes("bought"))).toBe(false);
  });

  it("records a declined trade instead of a completed trade", () => {
    const prev = baseSnapshot({
      ownership: { "scrap-yard": "a" },
      pendingTradeFrom: "a",
      pendingTradeTo: "b",
    });
    const next = minimalState({
      players: [...twoPlayers],
      ownership: { "scrap-yard": "a" },
      pendingTrade: null,
      tradeDraft: {
        fromPlayerId: "a",
        toPlayerId: "b",
        isCounter: false,
      },
      lastActionType: "reject_trade",
      phase: "turn_end",
    });

    const entries = historyEntriesFromDiff(prev, next, names, 14);
    expect(
      entries.some((e) => e.text === "Alice and Bob's trade was rejected"),
    ).toBe(true);
    expect(
      entries.some((e) => e.text.includes("counter-offer")),
    ).toBe(false);
    expect(
      entries.some((e) => e.text === "Alice and Bob completed a trade"),
    ).toBe(false);
  });

  it("records a cancelled pending trade", () => {
    const prev = baseSnapshot({
      pendingTradeFrom: "a",
      pendingTradeTo: "b",
    });
    const next = minimalState({
      players: [...twoPlayers],
      pendingTrade: null,
      lastActionType: "cancel_trade",
      phase: "turn_end",
    });

    const entries = historyEntriesFromDiff(prev, next, names, 15);
    expect(
      entries.some((e) => e.text === "Alice cancelled a trade with Bob"),
    ).toBe(true);
    expect(
      entries.some((e) => e.text === "Alice and Bob completed a trade"),
    ).toBe(false);
  });

  it("records a counter-offer draft instead of a completed trade", () => {
    const prev = baseSnapshot({
      pendingTradeFrom: "a",
      pendingTradeTo: "b",
    });
    const next = minimalState({
      players: [...twoPlayers],
      pendingTrade: null,
      tradeDraft: {
        fromPlayerId: "b",
        toPlayerId: "a",
        isCounter: true,
      },
      lastActionType: "counter_offer",
      phase: "turn_end",
    });

    const entries = historyEntriesFromDiff(prev, next, names, 13);
    expect(
      entries.some((e) => e.text === "Bob is composing a counter-offer"),
    ).toBe(true);
    expect(entries.some((e) => e.text.includes("completed a trade"))).toBe(
      false,
    );
  });

  it("records rent even when buildings change in the same update", () => {
    const prev = baseSnapshot({
      ownership: { "scrap-yard": "b" },
      buildings: { "scrap-yard": 1 },
      positions: { a: 0, b: 0 },
    });
    const next = minimalState({
      players: [
        { ...twoPlayers[0], cash: 1498, position: 1 },
        { ...twoPlayers[1], cash: 1502 },
      ],
      ownership: { "scrap-yard": "b" },
      buildings: { "scrap-yard": 2 },
    });

    const entries = historyEntriesFromDiff(prev, next, names, 13);
    expect(
      entries.some(
        (e) => e.text === "Alice paid $2 rent on Scrap Yard to Bob",
      ),
    ).toBe(true);
    expect(
      entries.some((e) => e.text.includes("built a house on Scrap Yard")),
    ).toBe(true);
  });
});

describe("appendHistory", () => {
  it("caps at max entries", () => {
    const existing = Array.from({ length: 48 }, (_, i) => ({
      id: `e${i}`,
      text: `t${i}`,
      at: i,
    }));
    const next = appendHistory(existing, [
      { id: "n1", text: "a", at: 100 },
      { id: "n2", text: "b", at: 101 },
      { id: "n3", text: "c", at: 102 },
    ]);
    expect(next).toHaveLength(50);
    expect(next.at(-1)?.id).toBe("n3");
  });
});
