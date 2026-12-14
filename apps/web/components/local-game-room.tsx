"use client";

import { useAnimatedPlayerPositions } from "@/hooks/use-animated-player-positions";
import { useCoinFlights } from "@/hooks/use-coin-flights";
import {
  isHoldingGameEvent,
  useGameEvents,
} from "@/hooks/use-game-events";
import { useGameFullscreen } from "@/hooks/use-game-fullscreen";
import { useGameHistory } from "@/hooks/use-game-history";
import { useGameTabLeader } from "@/hooks/use-game-tab-leader";
import { useDiceRolling } from "@/hooks/use-dice-rolling";
import { useLocalGame } from "@/hooks/use-local-game";
import { usePresentationFreeze } from "@/hooks/use-presentation-freeze";
import { debtActionHintSpaceIds } from "@/lib/debt-board-hints";
import { localLobbyPlayers } from "@/lib/local-game/session";
import { playTurnSound } from "@/lib/game-sounds";
import { MAX_PLAYERS, MIN_PLAYERS } from "@repo/shared";
import type { GameAction, TurnPhase } from "@repo/types";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import {
  Bot,
  Flag,
  Maximize2,
  Minimize2,
  Plus,
  Trash2,
  User,
} from "lucide-react";
import { GiveUpConfirmDialog } from "./give-up-vote";
import { HomeLink } from "./home-link";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { BoardEndTurnBand, BoardTurnActions } from "./board-turn-actions";
import { CoinFlightOverlay } from "./coin-flight-overlay";
import { GameBoard } from "./game-board/game-board";
import { PlayerPawn } from "./game-board/player-pawn";
import { GameNotifications, useNotifications } from "./game-notifications";
import { GameSidebar } from "./game-sidebar";
import {
  GoRaceOverlay,
  type GoRaceFinishResult,
} from "./go-race-overlay";
import { SoundMuteToggle } from "./sound-mute-toggle";
import { TurnEventDisplay } from "./turn-event-display";

const phaseLabels: Record<TurnPhase, string> = {
  roll: "Roll dice",
  jail_decision: "Jail",
  buy_decision: "Buy, auction, or pass",
  auction: "Auction",
  card_decision: "Card",
  debt_decision: "Pay debt",
  tax_decision: "Tax",
  salary_negotiation: "Salary review",
  go_race_betting: "GO Grand Prix — betting",
  go_race: "GO Grand Prix — racing",
  turn_end: "End turn",
  finished: "Game over",
};

const CLEAR_INSPECT_PHASES = new Set<TurnPhase>([
  "buy_decision",
  "auction",
  "card_decision",
  "tax_decision",
  "jail_decision",
  "salary_negotiation",
  "go_race_betting",
  "go_race",
  "finished",
]);

export function LocalGameRoom({
  hostName = "Player 1",
}: {
  hostName?: string;
}) {
  const isLeaderRef = useRef(true);
  const isAnimatingRef = useRef(false);
  const game = useLocalGame(hostName, { isLeaderRef, isAnimatingRef });
  const matchIdForLeader = game.snapshot?.matchId ?? "local-pending";
  const { isLeader, takeOver } = useGameTabLeader(matchIdForLeader, true);

  const {
    notifications,
    push: pushNotification,
    dismiss: dismissNotification,
  } = useNotifications();

  const { setError } = game;
  useEffect(() => {
    if (game.error) {
      pushNotification({
        type: "error",
        title: "Action failed",
        message: game.error,
        durationMs: 5000,
      });
      setError(null);
    }
  }, [game.error, pushNotification, setError]);

  const snapshot = game.snapshot;
  const controlUserId = game.controlUserId;
  const gameState = snapshot?.state ?? null;
  const dispatchGameAction = game.dispatchAction;

  const { positions: visualPositions, isAnimating } =
    useAnimatedPlayerPositions(gameState);
  const presentationState = usePresentationFreeze(gameState, isAnimating);

  useLayoutEffect(() => {
    isLeaderRef.current = isLeader;
  }, [isLeader]);

  const wasLeaderRef = useRef(isLeader);
  useEffect(() => {
    const becameLeader = isLeader && !wasLeaderRef.current;
    if (!becameLeader) {
      wasLeaderRef.current = isLeader;
      return;
    }
    if (game.loading) {
      return;
    }
    wasLeaderRef.current = true;
    void game.reloadFromDisk();
  }, [game, isLeader]);

  const actingKind = snapshot?.seats.find(
    (seat) => seat.playerId === controlUserId,
  )?.kind;
  // During bot decisions, avoid "your…" perspective SFX on the shared device.
  const eventSessionUserId =
    actingKind === "human" ? controlUserId : "__local_spectator__";

  const { activeEvent } = useGameEvents(
    gameState,
    eventSessionUserId,
    isAnimating,
  );
  const { flights, dismissFlight } = useCoinFlights(gameState, isAnimating);

  const prevHumanActorRef = useRef<string | null>(null);
  useEffect(() => {
    if (actingKind !== "human" || !controlUserId) {
      return;
    }
    if (prevHumanActorRef.current === controlUserId) {
      return;
    }
    const previous = prevHumanActorRef.current;
    prevHumanActorRef.current = controlUserId;
    if (previous != null && snapshot?.status === "IN_PROGRESS") {
      playTurnSound();
    }
  }, [actingKind, controlUserId, snapshot?.status]);

  const playerNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const seat of snapshot?.seats ?? []) {
      map.set(seat.playerId, seat.name);
    }
    return map;
  }, [snapshot?.seats]);

  const playerSeatById = useMemo(() => {
    const map = new Map<string, number>();
    for (const seat of snapshot?.seats ?? []) {
      map.set(seat.playerId, seat.seat);
    }
    return map;
  }, [snapshot?.seats]);

  const history = useGameHistory(gameState, playerNameById);

  const { diceRolling, beginDiceRoll, finishDiceRoll } = useDiceRolling();
  const [loanOpenGate, setLoanOpenGate] = useState<string | null>(null);
  const [selectedSpaceIdState, setSelectedSpaceIdState] = useState<
    string | null
  >(null);
  const [selectionPhase, setSelectionPhase] = useState("");
  const [actionPending, setActionPending] = useState(false);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const sidebarRef = useRef<HTMLElement | null>(null);

  const lastRaceResult: GoRaceFinishResult | null =
    activeEvent?.type === "go_race_finished" && activeEvent.winnerColor
      ? {
          winnerColor: activeEvent.winnerColor,
          bets: activeEvent.raceBets ?? {},
        }
      : null;

  useLayoutEffect(() => {
    isAnimatingRef.current = isAnimating || isHoldingGameEvent(activeEvent);
  }, [isAnimating, activeEvent]);

  const phase = gameState?.phase;
  const turnPlayerId = gameState
    ? gameState.players[gameState.currentTurnIndex]?.playerId
    : null;
  const canUseLoan =
    turnPlayerId === controlUserId &&
    (phase === "turn_end" || phase === "roll");
  const loanGate = `${turnPlayerId ?? ""}:${phase ?? ""}`;
  const loanOpen = canUseLoan && loanOpenGate === loanGate;

  const inspectGate =
    phase && CLEAR_INSPECT_PHASES.has(phase)
      ? `clear:${phase}`
      : `ok:${phase ?? ""}`;
  const selectedSpaceId =
    selectionPhase === inspectGate &&
    !inspectGate.startsWith("clear:") &&
    selectedSpaceIdState
      ? selectedSpaceIdState
      : null;

  const setSelectedSpaceId = (
    value: string | null | ((current: string | null) => string | null),
  ) => {
    const current = selectedSpaceId;
    const next = typeof value === "function" ? value(current) : value;
    if (next === null) {
      setSelectedSpaceIdState(null);
      setSelectionPhase(inspectGate);
      return;
    }
    if (inspectGate.startsWith("clear:")) {
      return;
    }
    setSelectedSpaceIdState(next);
    setSelectionPhase(inspectGate);
  };

  const dispatchAction = useCallback(
    async (action: GameAction) => {
      const isDiceRoll =
        action.type === "roll_dice" || action.type === "debug_roll_dice";
      if (isDiceRoll) {
        beginDiceRoll();
      }

      setActionPending(true);
      try {
        const result = await dispatchGameAction(action, controlUserId);
        if (isDiceRoll) {
          finishDiceRoll(result.ok);
        }
      } catch {
        if (isDiceRoll) {
          finishDiceRoll(false);
        }
      } finally {
        setActionPending(false);
      }
    },
    [beginDiceRoll, controlUserId, dispatchGameAction, finishDiceRoll],
  );

  const {
    ref: fullscreenRef,
    isFullscreen,
    isSupported,
    toggleFullscreen,
  } = useGameFullscreen();

  if (game.loading || !snapshot) {
    return (
      <div className="mx-auto max-w-5xl px-6 py-20">
        <div className="h-64 animate-pulse rounded-2xl bg-emerald-900/30" />
      </div>
    );
  }

  if (
    (snapshot.status === "WAITING" || snapshot.status === "IN_PROGRESS") &&
    !isLeader
  ) {
    return (
      <div className="mx-auto flex h-screen max-w-3xl flex-col items-center justify-center px-6 py-20 text-center">
        <h1 className="font-display text-3xl font-bold text-white">
          Game open in another tab
        </h1>
        <p className="mt-4 text-emerald-100/90">
          This local game is already active in another browser tab. Only one tab
          can control the game at a time.
        </p>
        <button
          type="button"
          onClick={() => {
            isLeaderRef.current = true;
            takeOver();
          }}
          className="mt-8 rounded-lg bg-white px-5 py-2.5 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-50"
        >
          Play in this tab instead
        </button>
        <HomeLink className="mt-4">Back to home</HomeLink>
      </div>
    );
  }

  const state = snapshot.state;
  const displayState = presentationState ?? state;
  const currentTurnPlayerId = state
    ? state.players[state.currentTurnIndex]?.playerId
    : null;
  const isMyTurn = currentTurnPlayerId === controlUserId;
  const actingSeat = snapshot.seats.find(
    (seat) => seat.playerId === controlUserId,
  );
  const winnerName = state?.winnerId
    ? playerNameById.get(state.winnerId)
    : null;
  const showFullscreenControls =
    isSupported && snapshot.status === "IN_PROGRESS" && !!state;
  const lobbyPlayers = localLobbyPlayers(snapshot);
  const debtHintSpaceIds = state
    ? debtActionHintSpaceIds(state, controlUserId)
    : new Set<string>();

  return (
    <div
      ref={fullscreenRef}
      className={
        isFullscreen
          ? "flex h-full w-full flex-col overflow-hidden bg-emerald-900"
          : undefined
      }
    >
      <GameNotifications
        notifications={notifications}
        onDismiss={dismissNotification}
      />

      {leaveConfirmOpen ? (
        <GiveUpConfirmDialog
          title="Leave game?"
          description="This clears the local save and returns you to the lobby."
          confirmLabel="Leave game"
          pending={false}
          onCancel={() => setLeaveConfirmOpen(false)}
          onConfirm={() => {
            setLeaveConfirmOpen(false);
            void game.abandon();
          }}
        />
      ) : null}

      <div
        className={
          isFullscreen
            ? "mx-auto flex min-h-0 w-full max-w-none flex-1 flex-col px-3 py-2 sm:px-4 sm:py-3"
            : snapshot.status === "IN_PROGRESS"
              ? "mx-auto flex h-dvh w-full max-w-384 flex-col gap-3 overflow-hidden px-4 py-3 sm:px-6 sm:py-4"
              : "mx-auto flex w-full max-w-384 flex-1 flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8"
        }
      >
        {!isFullscreen ? (
          <header className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1">
              <div className="flex items-center gap-3">
                <HomeLink />
                {snapshot.status === "IN_PROGRESS" ? (
                  <button
                    type="button"
                    onClick={() => setLeaveConfirmOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/25 bg-amber-950/40 px-2.5 py-1.5 text-xs text-amber-100 transition hover:bg-amber-950/70"
                  >
                    <Flag className="h-3.5 w-3.5 shrink-0" />
                    Leave game
                  </button>
                ) : null}
                <SoundMuteToggle />
              </div>
              {state && (
                <TurnEventDisplay
                  state={state}
                  playerNames={playerNameById}
                  sessionUserId={controlUserId}
                  variant="compact"
                />
              )}
            </div>
            {state && snapshot.status === "IN_PROGRESS" ? (
              <p className="text-xs text-emerald-200/70">
                {phaseLabels[state.phase]}
                {actingSeat ? ` · Playing as ${actingSeat.name}` : ""}
              </p>
            ) : null}
          </header>
        ) : null}

        {snapshot.status === "WAITING" ? (
          <section className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center py-2 sm:py-4">
            <div className="rounded-2xl border border-emerald-400/20 bg-emerald-950/50 p-4 shadow-lg sm:p-8">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div className="min-w-0">
                  <h2 className="text-xl font-semibold text-white">
                    Local lobby
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-emerald-100/75">
                    Pass-and-play or bots on this device. Autosaved in your
                    browser.
                  </p>
                </div>
                <p className="w-fit shrink-0 rounded-full border border-emerald-400/20 bg-emerald-900/40 px-2.5 py-1 text-xs font-medium text-emerald-100/80">
                  {snapshot.seats.length}/{MAX_PLAYERS}
                </p>
              </div>

              <ul className="mt-6 space-y-2">
                {lobbyPlayers.map((player) => {
                  const canRemove =
                    player.userId !== snapshot.hostPlayerId &&
                    snapshot.seats.length > MIN_PLAYERS;
                  return (
                    <li
                      key={player.id}
                      className="flex min-w-0 items-center gap-1.5 rounded-xl border border-emerald-400/10 bg-emerald-900/35 px-2.5 py-2 sm:gap-2 sm:px-3 sm:py-2.5"
                    >
                      <PlayerPawn seat={player.seat} />
                      <input
                        value={player.user.name}
                        onChange={(event) =>
                          void game.renameSeat(
                            player.userId,
                            event.target.value,
                          )
                        }
                        onBlur={() => void game.finalizeRename(player.userId)}
                        className="min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-2 py-1.5 text-sm text-white transition outline-none hover:border-emerald-400/15 focus:border-emerald-300/40 focus:bg-emerald-950/40"
                        aria-label={`Name for seat ${player.seat + 1}`}
                        placeholder={`Seat ${player.seat + 1}`}
                      />
                      <div className="flex w-8 shrink-0 justify-center">
                        {canRemove ? (
                          <button
                            type="button"
                            title="Remove seat"
                            aria-label="Remove seat"
                            onClick={() => void game.removeSeat(player.userId)}
                            className="rounded-md p-1.5 text-red-300/70 transition hover:bg-red-950/40 hover:text-red-200"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        ) : (
                          <span className="h-7 w-7" aria-hidden />
                        )}
                      </div>
                      <div
                        className="flex shrink-0 rounded-lg border border-emerald-400/20 bg-emerald-950/50 p-0.5"
                        role="group"
                        aria-label="Seat type"
                      >
                        <button
                          type="button"
                          title="Human"
                          aria-pressed={player.kind === "human"}
                          onClick={() =>
                            void game.setSeatKind(player.userId, "human")
                          }
                          className={`rounded-md p-1.5 transition ${
                            player.kind === "human"
                              ? "bg-emerald-500/30 text-white"
                              : "text-emerald-200/50 hover:text-emerald-100"
                          }`}
                        >
                          <User className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          title="Bot"
                          aria-pressed={player.kind === "bot"}
                          onClick={() =>
                            void game.setSeatKind(player.userId, "bot")
                          }
                          className={`rounded-md p-1.5 transition ${
                            player.kind === "bot"
                              ? "bg-emerald-500/30 text-white"
                              : "text-emerald-200/50 hover:text-emerald-100"
                          }`}
                        >
                          <Bot className="h-4 w-4" />
                        </button>
                      </div>
                    </li>
                  );
                })}

                {snapshot.seats.length < MAX_PLAYERS ? (
                  <li>
                    <button
                      type="button"
                      onClick={() => void game.addSeat("bot")}
                      className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-emerald-400/30 bg-emerald-900/15 px-3 py-3 text-sm font-medium text-emerald-100/80 transition hover:border-emerald-300/45 hover:bg-emerald-900/30 hover:text-emerald-50"
                    >
                      <Plus className="h-4 w-4" />
                      Add player
                    </button>
                  </li>
                ) : null}
              </ul>

              <button
                type="button"
                disabled={!game.canStart}
                onClick={() => void game.start()}
                className="mt-6 flex h-12 w-full items-center justify-center rounded-lg bg-white text-sm font-semibold text-emerald-950 shadow-md transition hover:bg-emerald-50 hover:shadow-lg disabled:opacity-50"
              >
                Start game
              </button>
              <p className="mt-3 text-center text-xs text-emerald-200/55">
                Need at least {MIN_PLAYERS} players · toggle human or bot per
                seat
              </p>
            </div>
          </section>
        ) : null}

        {snapshot.status === "IN_PROGRESS" && state ? (
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 md:grid-cols-[minmax(0,18.5rem)_minmax(0,1fr)] md:gap-4">
            <section
              ref={sidebarRef}
              className="relative order-2 min-h-0 space-y-4 overflow-y-auto overscroll-contain pr-1 md:order-1"
            >
              <GameSidebar
                state={displayState ?? state}
                sessionUserId={controlUserId}
                playerNames={playerNameById}
                playerSeats={playerSeatById}
                currentTurnPlayerId={currentTurnPlayerId}
                history={history}
                isActionPending={
                  actionPending ||
                  (isAnimating && state.phase !== "debt_decision")
                }
                canUseLoan={canUseLoan}
                onOpenLoan={() => setLoanOpenGate(loanGate)}
                dispatchAction={dispatchAction}
              />

              <CoinFlightOverlay
                flights={flights}
                containerRef={sidebarRef}
                onFlightDone={dismissFlight}
              />
            </section>

            <section className="relative order-1 flex min-h-0 min-w-0 items-center justify-center md:order-2">
              {showFullscreenControls ? (
                <button
                  type="button"
                  onClick={() => void toggleFullscreen()}
                  className={
                    isFullscreen
                      ? "absolute top-2 right-2 z-20 inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/30 bg-emerald-950/90 px-2.5 py-1.5 text-xs font-medium text-emerald-100 shadow-lg backdrop-blur-sm transition hover:border-emerald-400/50 hover:bg-emerald-950"
                      : "absolute top-0 right-0 z-10 hidden items-center gap-1.5 rounded-lg border border-emerald-400/25 bg-emerald-950/80 px-2.5 py-1.5 text-xs font-medium text-emerald-100 backdrop-blur-sm transition hover:border-emerald-400/40 hover:bg-emerald-950 md:inline-flex"
                  }
                  title={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
                  aria-label={
                    isFullscreen ? "Exit fullscreen" : "Enter fullscreen"
                  }
                >
                  {isFullscreen ? (
                    <>
                      <Minimize2 className="h-3.5 w-3.5" />
                      Exit
                    </>
                  ) : (
                    <>
                      <Maximize2 className="h-3.5 w-3.5" />
                      Fullscreen
                    </>
                  )}
                </button>
              ) : null}

              <LayoutGroup>
                <GameBoard
                  state={displayState ?? state}
                  playerNames={playerNameById}
                  playerSeats={playerSeatById}
                  currentTurnPlayerId={currentTurnPlayerId}
                  pendingSpaceId={isAnimating ? null : state.pendingSpaceId}
                  lastDiceRoll={state.lastDiceRoll}
                  diceRolling={diceRolling}
                  currentTurnName={
                    currentTurnPlayerId
                      ? playerNameById.get(currentTurnPlayerId)
                      : null
                  }
                  sessionUserId={controlUserId}
                  visualPositions={visualPositions}
                  fillHeight
                  className="h-full w-full"
                  canRollDice={
                    isMyTurn &&
                    state.phase === "roll" &&
                    !(controlUserId in state.jail) &&
                    !isAnimating
                  }
                  onRollDice={() => void dispatchAction({ type: "roll_dice" })}
                  rollDisabled={actionPending || isAnimating}
                  selectedSpaceId={selectedSpaceId}
                  onSelectSpace={(spaceId) =>
                    setSelectedSpaceId((current) =>
                      current === spaceId ? null : spaceId,
                    )
                  }
                  actionHintSpaceIds={debtHintSpaceIds}
                  bandOverlay={
                    isMyTurn &&
                    !isAnimating &&
                    state.phase === "turn_end" &&
                    !state.tradeDraft &&
                    !state.pendingTrade &&
                    state.players.some((p) => p.playerId === controlUserId) ? (
                      <BoardEndTurnBand
                        open
                        isActionPending={actionPending}
                        dispatchAction={dispatchAction}
                      />
                    ) : null
                  }
                />
                <div className="pointer-events-none absolute inset-0 z-50">
                  <BoardTurnActions
                    state={state}
                    sessionUserId={controlUserId}
                    playerNames={playerNameById}
                    isMyTurn={isMyTurn}
                    isActionPending={actionPending}
                    isAnimating={isAnimating}
                    activeEvent={activeEvent}
                    loanOpen={loanOpen}
                    onCloseLoan={() => setLoanOpenGate(null)}
                    canUseLoan={canUseLoan}
                    selectedSpaceId={selectedSpaceId}
                    onClearSelectedSpace={() => setSelectedSpaceId(null)}
                    dispatchAction={dispatchAction}
                  />
                </div>
              </LayoutGroup>

              {!isAnimating &&
              (state.phase === "go_race_betting" ||
                state.phase === "go_race" ||
                lastRaceResult) ? (
                <GoRaceOverlay
                  state={state}
                  sessionUserId={controlUserId}
                  playerNames={playerNameById}
                  isActionPending={actionPending}
                  dispatchAction={dispatchAction}
                  lastRaceResult={lastRaceResult}
                />
              ) : null}
            </section>
          </div>
        ) : null}

        {snapshot.status === "FINISHED" && state ? (
          <AnimatePresence>
            <motion.section
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="relative overflow-hidden rounded-2xl border border-emerald-400/20 bg-emerald-950/70 p-8 text-center"
            >
              <h2 className="text-3xl font-bold text-white">
                {winnerName ? `${winnerName} wins!` : "Game finished"}
              </h2>
              <button
                type="button"
                onClick={() => void game.newMatch()}
                className="mt-8 rounded-lg bg-white px-6 py-2.5 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-50"
              >
                New local game
              </button>
            </motion.section>
          </AnimatePresence>
        ) : null}
      </div>
    </div>
  );
}
