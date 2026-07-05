"use client";

import { GO_RACE_DURATION_MS } from "@repo/shared";
import { playGameSound } from "@/lib/game-sounds";
import type { GameAction, GameState, RaceColor } from "@repo/types";
import { useEffect, useMemo, useRef, useState } from "react";
import { GoRaceTrack, RACE_CAR_STYLE } from "./go-race-track";

interface GoRaceOverlayProps {
  state: GameState;
  sessionUserId: string;
  playerNames: Map<string, string>;
  isActionPending: boolean;
  dispatchAction: (action: GameAction) => Promise<void>;
  lastFinishedWinner?: RaceColor | null;
  onResultDismissed?: () => void;
}

const RACE_ORDER: RaceColor[] = ["red", "blue", "green"];

const CAR_COLORS: Record<
  RaceColor,
  { label: string; bg: string; accent: string; glow: string }
> = {
  red: {
    label: RACE_CAR_STYLE.red.label,
    bg: "bg-red-600",
    accent: "border-red-300",
    glow: "shadow-red-500/50",
  },
  blue: {
    label: RACE_CAR_STYLE.blue.label,
    bg: "bg-blue-600",
    accent: "border-blue-300",
    glow: "shadow-blue-500/50",
  },
  green: {
    label: RACE_CAR_STYLE.green.label,
    bg: "bg-emerald-600",
    accent: "border-emerald-300",
    glow: "shadow-emerald-500/50",
  },
};

export function GoRaceOverlay({
  state,
  sessionUserId,
  playerNames,
  isActionPending,
  dispatchAction,
  lastFinishedWinner,
  onResultDismissed,
}: GoRaceOverlayProps) {
  const goRace = state.goRace;
  const myPlayer = state.players.find((player) => player.playerId === sessionUserId);
  const [betAmount, setBetAmount] = useState(10);
  const [selectedColor, setSelectedColor] = useState<RaceColor>("red");
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [showResult, setShowResult] = useState(false);

  const dispatchRef = useRef(dispatchAction);
  const advanceSentRef = useRef(false);
  const finishSentRef = useRef(false);
  const raceSoundPlayedRef = useRef<number | null>(null);

  dispatchRef.current = dispatchAction;

  const myBetStatus = goRace?.bets[sessionUserId];
  const hasResponded = myBetStatus !== undefined;
  const isBetting = state.phase === "go_race_betting" && goRace?.stage === "betting";
  const isRacing = state.phase === "go_race" && goRace?.stage === "racing";
  const isActiveRace = isBetting || isRacing;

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
      void dispatchRef
        .current({ type: "advance_go_race" })
        .catch(() => {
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
    const finishAt = raceStartedAtMs + GO_RACE_DURATION_MS + 150;

    if (raceSoundPlayedRef.current !== raceStartedAtMs) {
      raceSoundPlayedRef.current = raceStartedAtMs;
      playGameSound("/sounds/race.mp3");
    }

    setNowMs(Date.now());

    const scheduleFinish = () => {
      if (finishSentRef.current) {
        return;
      }

      finishSentRef.current = true;
      void dispatchRef
        .current({ type: "finish_go_race" })
        .catch(() => {
          finishSentRef.current = false;
        });
    };

    const delay = Math.max(0, finishAt - Date.now());

    if (delay === 0) {
      scheduleFinish();
      return;
    }

    const finishTimer = window.setTimeout(scheduleFinish, delay);

    let frame = 0;
    const tick = () => {
      setNowMs(Date.now());
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);

    return () => {
      window.clearTimeout(finishTimer);
      window.cancelAnimationFrame(frame);
    };
  }, [goRace?.raceStartedAtMs, isRacing]);

  useEffect(() => {
    if (goRace?.bettingDeadlineMs) {
      setShowResult(false);
    }
  }, [goRace?.bettingDeadlineMs]);

  useEffect(() => {
    if (!lastFinishedWinner) {
      setShowResult(false);
      return;
    }

    setShowResult(true);
    const timer = window.setTimeout(() => {
      setShowResult(false);
      onResultDismissed?.();
    }, 3500);

    return () => window.clearTimeout(timer);
  }, [lastFinishedWinner, onResultDismissed]);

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

    return Math.min(
      1,
      (nowMs - goRace.raceStartedAtMs) / GO_RACE_DURATION_MS,
    );
  }, [goRace?.raceStartedAtMs, nowMs]);

  if (showResult && lastFinishedWinner && !goRace) {
    const winner = CAR_COLORS[lastFinishedWinner];

    return (
      <div className="absolute inset-0 z-40 flex items-center justify-center bg-emerald-950/80 p-6 backdrop-blur-sm">
        <div className="max-w-lg rounded-3xl border border-white/10 bg-emerald-950/90 p-8 text-center shadow-2xl">
          <p className="text-xs font-semibold tracking-[0.25em] text-amber-200/80 uppercase">
            GO Grand Prix
          </p>
          <p className="mt-4 text-3xl font-bold text-white">
            {winner.label} car wins!
          </p>
          <div
            className={`mx-auto mt-6 h-16 w-32 rounded-xl ${winner.bg} shadow-lg ${winner.glow}`}
          />
        </div>
      </div>
    );
  }

  if (!isActiveRace || !goRace) {
    return null;
  }

  const landingName =
    playerNames.get(goRace.landingPlayerId) ?? "A player";

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-emerald-950/85 p-4 backdrop-blur-sm sm:p-8">
      <div className="flex max-h-full w-full max-w-2xl flex-col overflow-y-auto rounded-3xl border border-emerald-400/20 bg-emerald-950/95 p-5 shadow-2xl sm:p-8">
        <p className="text-xs font-semibold tracking-[0.25em] text-amber-200/80 uppercase">
          GO Grand Prix
        </p>
        <h2 className="mt-2 text-2xl font-bold text-white">
          {isBetting
            ? "Place your bets!"
            : isRacing
              ? "And they're off!"
              : "Race finished"}
        </h2>
        <p className="mt-1 text-sm text-emerald-200/70">
          {landingName} landed on GO. Bet on red, blue, or green — winners get
          2× their wager.
        </p>

        {isBetting ? (
          <>
            <p className="mt-4 text-sm font-medium text-amber-100">
              Betting closes in {bettingSecondsLeft}s
            </p>

            {!myPlayer?.bankrupt && !hasResponded ? (
              <div className="mt-5 space-y-4">
                <div className="grid grid-cols-3 gap-3">
                  {RACE_ORDER.map((color) => {
                    const car = CAR_COLORS[color];
                    const selected = selectedColor === color;

                    return (
                      <button
                        key={color}
                        type="button"
                        onClick={() => setSelectedColor(color)}
                        className={`rounded-2xl border-2 p-4 transition ${
                          selected
                            ? `${car.accent} bg-emerald-900/60 ring-2 ring-white/20`
                            : "border-emerald-400/20 bg-emerald-900/30 hover:bg-emerald-900/50"
                        }`}
                      >
                        <div
                          className={`mx-auto h-10 w-20 rounded-lg ${car.bg} shadow-md ${car.glow}`}
                        />
                        <p className="mt-3 text-sm font-semibold text-white">
                          {car.label}
                        </p>
                      </button>
                    );
                  })}
                </div>

                <label className="flex items-center gap-3 text-sm text-emerald-100">
                  Bet amount
                  <input
                    type="number"
                    min={1}
                    max={myPlayer?.cash ?? 1}
                    value={betAmount}
                    onChange={(event) =>
                      setBetAmount(Number(event.target.value))
                    }
                    className="w-28 rounded-lg border border-emerald-400/20 bg-emerald-900/40 px-3 py-2"
                  />
                </label>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={isActionPending || !myPlayer}
                    onClick={() =>
                      void dispatchAction({
                        type: "place_race_bet",
                        color: selectedColor,
                        amount: betAmount,
                      })
                    }
                    className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-50 disabled:opacity-60"
                  >
                    Bet ${betAmount} on {CAR_COLORS[selectedColor].label}
                  </button>
                  <button
                    type="button"
                    disabled={isActionPending}
                    onClick={() => void dispatchAction({ type: "pass_race_bet" })}
                    className="rounded-lg border border-emerald-400/30 px-4 py-2 text-sm font-medium text-emerald-100 transition hover:bg-emerald-900/60 disabled:opacity-60"
                  >
                    Pass
                  </button>
                </div>
              </div>
            ) : (
              <p className="mt-5 text-sm text-emerald-200/80">
                {myPlayer?.bankrupt
                  ? "Bankrupt players cannot bet."
                  : hasResponded
                    ? myBetStatus === "passed"
                      ? "You passed on this race."
                      : `You bet $${myBetStatus.amount} on ${CAR_COLORS[myBetStatus.color].label}.`
                    : "Waiting for your bet..."}
              </p>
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
            <p className="text-center text-sm text-emerald-200/70">
              {raceProgress >= 1
                ? "Photo finish!"
                : `${Math.max(0, Math.ceil((GO_RACE_DURATION_MS - (nowMs - (goRace.raceStartedAtMs ?? nowMs))) / 1000))}s remaining`}
            </p>
          </div>
        ) : null}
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

          let label = "Waiting...";

          if (status === "passed") {
            label = "Passed";
          } else if (status) {
            label = `$${status.amount} on ${CAR_COLORS[status.color].label}`;
          }

          return (
            <li
              key={player.playerId}
              className="flex items-center justify-between rounded-lg bg-emerald-900/30 px-3 py-2 text-sm"
            >
              <span className="text-emerald-50">{name}</span>
              <span className="text-emerald-200/70">{label}</span>
            </li>
          );
        })}
    </ul>
  );
}
