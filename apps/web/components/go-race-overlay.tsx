"use client";

import { GO_RACE_DURATION_MS, GO_RACE_MOTION_MS } from "@repo/shared";
import type {
  GameAction,
  GameState,
  GoRaceBet,
  RaceColor,
} from "@repo/types";
import { useEffect, useMemo, useRef, useState } from "react";
import { GoRaceTrack, RaceCarIcon, RACE_CAR_STYLE } from "./go-race-track";

export interface GoRaceFinishResult {
  winnerColor: RaceColor;
  bets: Record<string, GoRaceBet | "passed">;
}

interface GoRaceOverlayProps {
  state: GameState;
  sessionUserId: string;
  playerNames: Map<string, string>;
  isActionPending: boolean;
  dispatchAction: (action: GameAction) => Promise<void>;
  lastRaceResult?: GoRaceFinishResult | null;
  onResultDismissed?: () => void;
}

const RACE_ORDER: RaceColor[] = ["red", "blue", "green"];

const CAR_COLORS: Record<
  RaceColor,
  { label: string; accent: string; selectedBg: string; ring: string }
> = {
  red: {
    label: RACE_CAR_STYLE.red.label,
    accent: "border-red-400",
    selectedBg: "bg-red-950/70",
    ring: "ring-red-400/40",
  },
  blue: {
    label: RACE_CAR_STYLE.blue.label,
    accent: "border-blue-400",
    selectedBg: "bg-blue-950/70",
    ring: "ring-blue-400/40",
  },
  green: {
    label: RACE_CAR_STYLE.green.label,
    accent: "border-emerald-400",
    selectedBg: "bg-emerald-950/70",
    ring: "ring-emerald-400/40",
  },
};

const BET_PRESETS = [10, 25, 50, 100] as const;

type RaceOutcome =
  | { kind: "won"; wager: number; payout: number; color: RaceColor }
  | { kind: "lost"; wager: number; color: RaceColor }
  | { kind: "passed" }
  | { kind: "none" };

function getRaceOutcome(
  bet: GoRaceBet | "passed" | undefined,
  winnerColor: RaceColor,
): RaceOutcome {
  if (!bet) {
    return { kind: "none" };
  }

  if (bet === "passed") {
    return { kind: "passed" };
  }

  if (bet.color === winnerColor) {
    return {
      kind: "won",
      wager: bet.amount,
      payout: bet.amount * 2,
      color: bet.color,
    };
  }

  return { kind: "lost", wager: bet.amount, color: bet.color };
}

function formatDelta(outcome: RaceOutcome): string {
  if (outcome.kind === "won") {
    return `+$${outcome.wager}`;
  }

  if (outcome.kind === "lost") {
    return `-$${outcome.wager}`;
  }

  return "—";
}

export function GoRaceOverlay({
  state,
  sessionUserId,
  playerNames,
  isActionPending,
  dispatchAction,
  lastRaceResult,
  onResultDismissed,
}: GoRaceOverlayProps) {
  const goRace = state.goRace;
  const myPlayer = state.players.find(
    (player) => player.playerId === sessionUserId,
  );
  const maxCash = myPlayer?.cash ?? 1;
  const [betAmount, setBetAmount] = useState(10);
  const [selectedColor, setSelectedColor] = useState<RaceColor>("red");
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [showResult, setShowResult] = useState(false);

  const dispatchRef = useRef(dispatchAction);
  const advanceSentRef = useRef(false);
  const finishSentRef = useRef(false);

  dispatchRef.current = dispatchAction;

  const myBetStatus = goRace?.bets[sessionUserId];
  const hasResponded = myBetStatus !== undefined;
  const isBetting =
    state.phase === "go_race_betting" && goRace?.stage === "betting";
  const isRacing = state.phase === "go_race" && goRace?.stage === "racing";
  const isActiveRace = isBetting || isRacing;

  const clampedBet = Math.min(Math.max(1, betAmount || 1), maxCash);

  useEffect(() => {
    advanceSentRef.current = false;
    finishSentRef.current = false;
  }, [goRace?.bettingDeadlineMs, goRace?.raceStartedAtMs]);

  useEffect(() => {
    if (!isBetting) {
      return;
    }

    setNowMs(Date.now());
    const interval = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [isBetting, goRace?.bettingDeadlineMs]);

  useEffect(() => {
    if (!isBetting || !goRace) {
      return;
    }

    const scheduleAdvance = () => {
      if (advanceSentRef.current) {
        return;
      }

      advanceSentRef.current = true;
      void dispatchRef.current({ type: "advance_go_race" }).catch(() => {
        advanceSentRef.current = false;
      });
    };

    const delay = Math.max(0, goRace.bettingDeadlineMs - Date.now());

    if (delay === 0) {
      scheduleAdvance();
      return;
    }

    const timer = window.setTimeout(scheduleAdvance, delay);
    return () => window.clearTimeout(timer);
  }, [goRace?.bettingDeadlineMs, isBetting]);

  useEffect(() => {
    if (!isRacing || !goRace?.raceStartedAtMs) {
      return;
    }

    const raceStartedAtMs = goRace.raceStartedAtMs;
    const finishAt = raceStartedAtMs + GO_RACE_DURATION_MS + 400;

    setNowMs(Date.now());

    let cancelled = false;
    let finishTimer = 0;
    let retryTimer = 0;

    const tryFinish = () => {
      if (cancelled) {
        return;
      }

      void dispatchRef.current({ type: "finish_go_race" }).finally(() => {
        if (cancelled) {
          return;
        }

        retryTimer = window.setTimeout(tryFinish, 400);
      });
    };

    const scheduleFinish = () => {
      if (cancelled || finishSentRef.current) {
        return;
      }

      finishSentRef.current = true;
      tryFinish();
    };

    const delay = Math.max(0, finishAt - Date.now());
    finishTimer = window.setTimeout(scheduleFinish, delay);

    let frame = 0;
    const tick = () => {
      setNowMs(Date.now());
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      window.clearTimeout(finishTimer);
      window.clearTimeout(retryTimer);
      window.cancelAnimationFrame(frame);
    };
  }, [goRace?.raceStartedAtMs, isRacing]);

  useEffect(() => {
    if (goRace?.bettingDeadlineMs) {
      setShowResult(false);
    }
  }, [goRace?.bettingDeadlineMs]);

  useEffect(() => {
    if (!lastRaceResult) {
      setShowResult(false);
      return;
    }

    setShowResult(true);

    const timer = window.setTimeout(() => {
      setShowResult(false);
      onResultDismissed?.();
    }, 4500);

    return () => window.clearTimeout(timer);
  }, [lastRaceResult, onResultDismissed]);

  const bettingSecondsLeft = useMemo(() => {
    if (!goRace) {
      return 0;
    }

    return Math.max(0, Math.ceil((goRace.bettingDeadlineMs - nowMs) / 1000));
  }, [goRace, nowMs]);

  const raceProgress = useMemo(() => {
    if (!goRace?.raceStartedAtMs) {
      return 0;
    }

    return Math.min(1, (nowMs - goRace.raceStartedAtMs) / GO_RACE_MOTION_MS);
  }, [goRace?.raceStartedAtMs, nowMs]);

  if (showResult && lastRaceResult && !goRace) {
    return (
      <RaceResultPanel
        result={lastRaceResult}
        state={state}
        sessionUserId={sessionUserId}
        playerNames={playerNames}
      />
    );
  }

  if (!isActiveRace || !goRace) {
    return null;
  }

  const landingName = playerNames.get(goRace.landingPlayerId) ?? "A player";

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-emerald-950/85 p-3 backdrop-blur-sm sm:p-8">
      <div className="flex max-h-full w-full max-w-lg flex-col overflow-y-auto rounded-3xl border border-emerald-400/20 bg-emerald-950/95 p-4 shadow-2xl sm:max-w-2xl sm:p-8">
        <p className="text-xs font-semibold tracking-[0.25em] text-amber-200/80 uppercase">
          GO Grand Prix
        </p>
        <h2 className="mt-2 text-xl font-bold text-white sm:text-2xl">
          {isBetting
            ? "Place your bets!"
            : isRacing
              ? "And they're off!"
              : "Race finished"}
        </h2>
        <p className="mt-1 text-sm text-emerald-200/70">
          {landingName} landed on GO. Pick a car — winners collect{" "}
          <span className="font-semibold text-amber-200">2×</span> their wager.
        </p>

        {isBetting ? (
          <>
            <div className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-amber-500/10 px-3 py-2">
              <p className="text-sm font-medium text-amber-100">
                Betting closes in{" "}
                <span className="tabular-nums">{bettingSecondsLeft}s</span>
              </p>
              {myPlayer && !myPlayer.bankrupt ? (
                <p className="text-xs text-emerald-200/70">
                  Cash ${myPlayer.cash}
                </p>
              ) : null}
            </div>

            {!myPlayer?.bankrupt && !hasResponded ? (
              <div className="mt-5 space-y-5">
                <div>
                  <p className="mb-2 text-xs font-semibold tracking-wider text-emerald-200/60 uppercase">
                    1. Choose a car
                  </p>
                  <div className="grid grid-cols-3 gap-2 sm:gap-3">
                    {RACE_ORDER.map((color) => {
                      const car = CAR_COLORS[color];
                      const selected = selectedColor === color;

                      return (
                        <button
                          key={color}
                          type="button"
                          onClick={() => setSelectedColor(color)}
                          className={`flex min-h-22 flex-col items-center justify-center rounded-2xl border-2 px-2 py-3 transition sm:min-h-28 sm:px-3 ${
                            selected
                              ? `${car.accent} ${car.selectedBg} ring-2 ${car.ring}`
                              : "border-emerald-400/20 bg-emerald-900/30 hover:bg-emerald-900/50"
                          }`}
                        >
                          <RaceCarIcon
                            color={color}
                            className="h-8 w-full max-w-22 sm:h-10 sm:max-w-28"
                          />
                          <p className="mt-2 text-sm font-semibold text-white">
                            {car.label}
                          </p>
                          {selected ? (
                            <p className="mt-0.5 text-[10px] font-medium text-amber-200">
                              Selected
                            </p>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-xs font-semibold tracking-wider text-emerald-200/60 uppercase">
                    2. Set your wager
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {BET_PRESETS.filter((amount) => amount <= maxCash).map(
                      (amount) => (
                        <button
                          key={amount}
                          type="button"
                          onClick={() => setBetAmount(amount)}
                          className={`min-h-10 rounded-xl border px-3 py-2 text-sm font-semibold transition ${
                            betAmount === amount
                              ? "border-white bg-white text-emerald-950"
                              : "border-emerald-400/25 bg-emerald-900/40 text-emerald-50 hover:bg-emerald-900/70"
                          }`}
                        >
                          ${amount}
                        </button>
                      ),
                    )}
                    <button
                      type="button"
                      onClick={() => setBetAmount(maxCash)}
                      className={`min-h-10 rounded-xl border px-3 py-2 text-sm font-semibold transition ${
                        betAmount === maxCash
                          ? "border-amber-300 bg-amber-300 text-emerald-950"
                          : "border-amber-400/30 bg-amber-500/10 text-amber-100 hover:bg-amber-500/20"
                      }`}
                    >
                      All in ${maxCash}
                    </button>
                  </div>

                  <label className="mt-3 flex items-center gap-3 text-sm text-emerald-100">
                    <span className="shrink-0">Custom</span>
                    <input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={maxCash}
                      value={betAmount}
                      onChange={(event) =>
                        setBetAmount(Number(event.target.value))
                      }
                      className="min-h-11 w-full max-w-32 rounded-xl border border-emerald-400/20 bg-emerald-900/40 px-3 py-2 tabular-nums"
                    />
                  </label>

                  <p className="mt-2 text-xs text-emerald-200/60">
                    Win payout{" "}
                    <span className="font-semibold text-amber-200">
                      ${clampedBet * 2}
                    </span>{" "}
                    (get your stake back + ${clampedBet})
                  </p>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <button
                    type="button"
                    disabled={
                      isActionPending || !myPlayer || clampedBet < 1
                    }
                    onClick={() =>
                      void dispatchAction({
                        type: "place_race_bet",
                        color: selectedColor,
                        amount: clampedBet,
                      })
                    }
                    className="flex min-h-12 flex-1 items-center justify-center gap-3 rounded-xl bg-white px-4 py-3 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-50 disabled:opacity-60"
                  >
                    <RaceCarIcon
                      color={selectedColor}
                      className="h-6 w-16 shrink-0"
                    />
                    <span>
                      Bet ${clampedBet} on {CAR_COLORS[selectedColor].label}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={isActionPending}
                    onClick={() =>
                      void dispatchAction({ type: "pass_race_bet" })
                    }
                    className="min-h-12 rounded-xl border border-emerald-400/30 px-4 py-3 text-sm font-medium text-emerald-100 transition hover:bg-emerald-900/60 disabled:opacity-60 sm:px-5"
                  >
                    Pass
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-5 rounded-2xl border border-emerald-400/15 bg-emerald-900/40 p-4">
                {myPlayer?.bankrupt ? (
                  <p className="text-sm text-emerald-200/80">
                    Bankrupt players cannot bet.
                  </p>
                ) : !hasResponded || myBetStatus === undefined ? (
                  <p className="text-sm text-emerald-200/80">
                    Waiting for your bet...
                  </p>
                ) : myBetStatus === "passed" ? (
                  <p className="text-sm text-emerald-200/80">
                    You passed on this race.
                  </p>
                ) : (
                  <div className="flex items-center gap-3">
                    <RaceCarIcon
                      color={myBetStatus.color}
                      className="h-8 w-20"
                    />
                    <div>
                      <p className="text-sm font-semibold text-white">
                        You&apos;re locked in
                      </p>
                      <p className="text-sm text-emerald-200/80">
                        ${myBetStatus.amount} on{" "}
                        {CAR_COLORS[myBetStatus.color].label}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}

            <BetStatusList
              state={state}
              playerNames={playerNames}
              bets={goRace.bets}
            />
          </>
        ) : null}

        {isRacing && goRace.winnerColor ? (
          <div className="mt-6 space-y-3">
            <GoRaceTrack
              winnerColor={goRace.winnerColor}
              progress={raceProgress}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function RaceResultPanel({
  result,
  state,
  sessionUserId,
  playerNames,
}: {
  result: GoRaceFinishResult;
  state: GameState;
  sessionUserId: string;
  playerNames: Map<string, string>;
}) {
  const winner = CAR_COLORS[result.winnerColor];
  const myOutcome = getRaceOutcome(
    result.bets[sessionUserId],
    result.winnerColor,
  );

  let headline = `${winner.label} wins!`;
  let subline = "You sat this one out.";

  if (myOutcome.kind === "won") {
    headline = `You won $${myOutcome.wager}!`;
    subline = `${winner.label} took the checkered flag — payout $${myOutcome.payout}.`;
  } else if (myOutcome.kind === "lost") {
    headline = `You lost $${myOutcome.wager}`;
    subline = `${winner.label} won. Better luck next lap.`;
  } else if (myOutcome.kind === "passed") {
    subline = `${winner.label} won. You passed on betting.`;
  }

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-emerald-950/80 p-3 backdrop-blur-sm sm:p-6">
      <div className="max-h-full w-full max-w-lg overflow-y-auto rounded-3xl border border-white/10 bg-emerald-950/95 p-5 shadow-2xl sm:p-8">
        <p className="text-xs font-semibold tracking-[0.25em] text-amber-200/80 uppercase">
          GO Grand Prix
        </p>

        <div className="mt-4 flex flex-col items-center text-center">
          <RaceCarIcon
            color={result.winnerColor}
            className="h-12 w-36"
            glow
          />
          <p className="mt-4 text-2xl font-bold text-white sm:text-3xl">
            {headline}
          </p>
          <p className="mt-1 text-sm text-emerald-200/70">{subline}</p>
        </div>

        <ul className="mt-6 space-y-2 border-t border-emerald-400/10 pt-4">
          {state.players
            .filter((player) => !player.bankrupt)
            .map((player) => {
              const outcome = getRaceOutcome(
                result.bets[player.playerId],
                result.winnerColor,
              );
              const name = playerNames.get(player.playerId) ?? "Player";
              const isMe = player.playerId === sessionUserId;
              const delta = formatDelta(outcome);

              return (
                <li
                  key={player.playerId}
                  className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm ${
                    isMe ? "bg-emerald-800/50" : "bg-emerald-900/30"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    {outcome.kind === "won" || outcome.kind === "lost" ? (
                      <RaceCarIcon
                        color={outcome.color}
                        className="h-5 w-12 shrink-0"
                      />
                    ) : (
                      <span className="inline-block h-5 w-12 shrink-0" />
                    )}
                    <span className="truncate text-emerald-50">
                      {name}
                      {isMe ? " (you)" : ""}
                    </span>
                  </div>
                  <span
                    className={`shrink-0 tabular-nums font-semibold ${
                      outcome.kind === "won"
                        ? "text-amber-200"
                        : outcome.kind === "lost"
                          ? "text-rose-300"
                          : "text-emerald-200/50"
                    }`}
                  >
                    {delta}
                  </span>
                </li>
              );
            })}
        </ul>
      </div>
    </div>
  );
}

function BetStatusList({
  state,
  playerNames,
  bets,
}: {
  state: GameState;
  playerNames: Map<string, string>;
  bets: NonNullable<GameState["goRace"]>["bets"];
}) {
  return (
    <ul className="mt-6 space-y-2 border-t border-emerald-400/10 pt-4">
      {state.players
        .filter((player) => !player.bankrupt)
        .map((player) => {
          const status = bets[player.playerId];
          const name = playerNames.get(player.playerId) ?? "Player";

          return (
            <li
              key={player.playerId}
              className="flex items-center justify-between gap-3 rounded-lg bg-emerald-900/30 px-3 py-2 text-sm"
            >
              <span className="truncate text-emerald-50">{name}</span>
              {status === undefined ? (
                <span className="text-emerald-200/50">Waiting...</span>
              ) : status === "passed" ? (
                <span className="text-emerald-200/70">Passed</span>
              ) : (
                <span className="flex items-center gap-2 text-emerald-100">
                  <RaceCarIcon color={status.color} className="h-5 w-12" />
                  <span className="tabular-nums">${status.amount}</span>
                </span>
              )}
            </li>
          );
        })}
    </ul>
  );
}
