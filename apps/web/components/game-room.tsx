"use client";

import { useAnimatedPlayerPositions } from "@/hooks/use-animated-player-positions";
import { useCoinFlights } from "@/hooks/use-coin-flights";
import { useGameEvents } from "@/hooks/use-game-events";
import { useGameFullscreen } from "@/hooks/use-game-fullscreen";
import { useGameHistory } from "@/hooks/use-game-history";
import { useGameSocket } from "@/hooks/use-game-socket";
import { useGameTabLeader } from "@/hooks/use-game-tab-leader";
import { usePresentationFreeze } from "@/hooks/use-presentation-freeze";
import { useTRPC } from "@/trpc/client";
import {
  gameLookupFromRouteParam,
  gamePathFromCode,
  isGameCode,
} from "@repo/shared";
import type { GameAction, TurnPhase } from "@repo/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import { Maximize2, Minimize2, Loader2 } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BoardEndTurnBand, BoardTurnActions } from "./board-turn-actions";
import { CoinFlightOverlay } from "./coin-flight-overlay";
import { DevLandingPicker } from "./dev-landing-picker";
import { getPlayerColor } from "./game-board/board-layout";
import { GameBoard } from "./game-board/game-board";
import { PlayerPawn } from "./game-board/player-pawn";
import { GameSidebar } from "./game-sidebar";
import { GameNotifications, useNotifications } from "./game-notifications";
import { GameRoomHeader } from "./game-room-header";
import {
  applyLocalGiveUpExpiry,
  getGiveUpOpponentName,
  GiveUpConfirmDialog,
  GiveUpVoteOverlay,
} from "./give-up-vote";
import { isClientRematchEligible, RematchVoteOverlay } from "./rematch-vote";
import { GoRaceOverlay, type GoRaceFinishResult } from "./go-race-overlay";

interface GameRoomProps {
  routeParam: string;
  userId: string;
}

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

/** Confetti particle for win screen */
function ConfettiParticle({
  x,
  color,
  delay,
  drift,
  duration,
  repeatDelay,
}: {
  x: number;
  color: string;
  delay: number;
  drift: number;
  duration: number;
  repeatDelay: number;
}) {
  return (
    <motion.div
      className="pointer-events-none absolute top-0 rounded-sm"
      style={{ left: `${x}%`, width: 8, height: 14, backgroundColor: color }}
      initial={{ y: -20, opacity: 1, rotate: 0 }}
      animate={{
        y: 600,
        opacity: [1, 1, 0],
        rotate: [0, 180, 360, 540],
        x: [drift],
      }}
      transition={{
        duration,
        delay,
        ease: "easeIn",
        repeat: Infinity,
        repeatDelay,
      }}
    />
  );
}

const CONFETTI_COLORS = [
  "#f59e0b",
  "#10b981",
  "#3b82f6",
  "#ec4899",
  "#8b5cf6",
  "#ef4444",
  "#14b8a6",
  "#f97316",
];

function Confetti() {
  const [particles] = useState(() =>
    Array.from({ length: 32 }, (_, i) => ({
      x: (i / 32) * 100,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length]!,
      delay: (i / 32) * 2,
      drift: (Math.random() - 0.5) * 60,
      duration: 2.5 + Math.random() * 1.5,
      repeatDelay: Math.random() * 2,
    })),
  );

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {particles.map((p, i) => (
        <ConfettiParticle key={i} {...p} />
      ))}
    </div>
  );
}

export function GameRoom({ routeParam, userId }: GameRoomProps) {
  const trpc = useTRPC();
  const router = useRouter();
  const queryClient = useQueryClient();
  const gameLookup = useMemo(
    () => gameLookupFromRouteParam(routeParam),
    [routeParam],
  );
  const {
    notifications,
    push: pushNotification,
    dismiss: dismissNotification,
  } = useNotifications();
  const [joinError, setJoinError] = useState<string | null>(null);
  const joinAttemptedRef = useRef(false);

  const showError = useCallback(
    (message: string) => {
      pushNotification({
        type: "error",
        title: "Action failed",
        message,
        durationMs: 6000,
      });
    },
    [pushNotification],
  );

  const [fallbackActionPending, setFallbackActionPending] = useState(false);
  const socketConnectedRef = useRef(false);

  const gameQuery = useQuery({
    ...trpc.game.get.queryOptions(gameLookup),
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      if (status === "FINISHED") return false;
      if (socketConnectedRef.current) return false;
      return status ? 10_000 : false;
    },
  });

  const game = gameQuery.data;

  const resolvedGameId = gameQuery.data?.id ?? null;

  const joinGame = useMutation(
    trpc.game.join.mutationOptions({
      onSuccess: (lobby) => {
        setJoinError(null);
        queryClient.setQueryData(trpc.game.get.queryKey(gameLookup), lobby);
        queryClient.setQueryData(
          trpc.game.get.queryKey({ code: lobby.code }),
          lobby,
        );
      },
      onError: (err) => {
        setJoinError(err.message);
      },
    }),
  );

  useEffect(() => {
    if (!game || joinAttemptedRef.current) {
      return;
    }

    if (game.isMember || game.status !== "WAITING") {
      return;
    }

    joinAttemptedRef.current = true;
    joinGame.mutate({ code: game.code });
  }, [game, joinGame]);

  useEffect(() => {
    if (!game || isGameCode(routeParam)) return;

    queryClient.setQueryData(trpc.game.get.queryKey({ code: game.code }), game);
    router.replace(gamePathFromCode(game.code));
  }, [game, queryClient, routeParam, router, trpc.game.get]);

  const gameStatus = gameQuery.data?.status;
  const gameState = gameQuery.data?.state ?? null;
  const { positions: visualPositions, isAnimating } =
    useAnimatedPlayerPositions(gameState);
  const presentationState = usePresentationFreeze(gameState, isAnimating);
  const { activeEvent } = useGameEvents(gameState, userId, isAnimating);
  const { flights, dismissFlight } = useCoinFlights(gameState, isAnimating);
  const playerNamesForHooks = useMemo(() => {
    const map = new Map<string, string>();
    for (const player of gameQuery.data?.players ?? []) {
      map.set(player.userId, player.user.name);
    }
    return map;
  }, [gameQuery.data?.players]);
  const history = useGameHistory(gameState, playerNamesForHooks);
  const [selectedSpaceIdState, setSelectedSpaceIdState] = useState<
    string | null
  >(null);
  const [selectionPhase, setSelectionPhase] = useState<string | null>(null);
  const sidebarRef = useRef<HTMLElement | null>(null);
  const [raceFinish, setRaceFinish] = useState<{
    seq: number;
    result: GoRaceFinishResult;
  } | null>(null);
  const lastFinishedEventSeqRef = useRef(0);
  const bettingDeadlineMs =
    gameState?.phase === "go_race_betting" && gameState.goRace
      ? gameState.goRace.bettingDeadlineMs
      : null;

  const lastRaceResult =
    bettingDeadlineMs != null ? null : (raceFinish?.result ?? null);

  const handleRaceResultDismissed = useCallback(() => {
    setRaceFinish(null);
  }, []);

  useEffect(() => {
    if (bettingDeadlineMs != null) {
      lastFinishedEventSeqRef.current = 0;
      const timer = window.setTimeout(() => {
        setRaceFinish(null);
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, [bettingDeadlineMs]);

  useEffect(() => {
    if (
      activeEvent?.type === "go_race_finished" &&
      activeEvent.winnerColor &&
      activeEvent.seq > lastFinishedEventSeqRef.current
    ) {
      lastFinishedEventSeqRef.current = activeEvent.seq;
      const result = {
        winnerColor: activeEvent.winnerColor,
        bets: activeEvent.raceBets ?? {},
      };
      const seq = activeEvent.seq;
      const timer = window.setTimeout(() => {
        setRaceFinish({ seq, result });
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, [activeEvent]);

  const { isLeader: isTabLeader, takeOver } = useGameTabLeader(
    resolvedGameId ?? routeParam,
    (gameStatus === "WAITING" ||
      gameStatus === "IN_PROGRESS" ||
      gameStatus === "FINISHED") &&
      !!resolvedGameId,
  );
  const socketEnabled =
    (gameStatus === "WAITING" ||
      gameStatus === "IN_PROGRESS" ||
      gameStatus === "FINISHED") &&
    isTabLeader;
  const {
    connected,
    roomJoined,
    actionPending,
    emitAction,
    giveUpStatus,
    setGiveUpStatus,
    startGiveUpVote,
    voteGiveUpYes,
    rematchStatus,
    startRematchVote,
    voteRematchYes,
    expireRematchVote,
    setOnRematchReady,
  } = useGameSocket(
    resolvedGameId ?? "",
    socketEnabled && !!resolvedGameId,
    gameLookup,
  );

  useEffect(() => {
    socketConnectedRef.current = roomJoined;
  }, [roomJoined]);

  const [giveUpPending, setGiveUpPending] = useState(false);
  const [giveUpConfirmOpen, setGiveUpConfirmOpen] = useState(false);
  const [giveUpVoting, setGiveUpVoting] = useState(false);
  const [rematchPending, setRematchPending] = useState(false);
  const [rematchVoting, setRematchVoting] = useState(false);

  useEffect(() => {
    setOnRematchReady((payload) => {
      router.push(gamePathFromCode(payload.code));
    });
    return () => setOnRematchReady(null);
  }, [router, setOnRematchReady]);

  const handleGiveUpExpired = useCallback(() => {
    setGiveUpStatus((current) => applyLocalGiveUpExpiry(current));
  }, [setGiveUpStatus]);

  const handleStartGiveUp = useCallback(async () => {
    setGiveUpPending(true);
    try {
      await startGiveUpVote();
      setGiveUpConfirmOpen(false);
    } catch (err) {
      showError(err instanceof Error ? err.message : "Give-up vote failed");
    } finally {
      setGiveUpPending(false);
    }
  }, [showError, startGiveUpVote]);

  const handleCallGiveUp = useCallback(() => {
    if (!gameState) {
      return;
    }

    const activeCount = gameState.players.filter(
      (player) => !player.bankrupt,
    ).length;
    if (activeCount === 2) {
      setGiveUpConfirmOpen(true);
      return;
    }

    void handleStartGiveUp();
  }, [gameState, handleStartGiveUp]);

  const handleVoteGiveUpYes = useCallback(async () => {
    setGiveUpVoting(true);
    try {
      await voteGiveUpYes();
    } catch (err) {
      showError(err instanceof Error ? err.message : "Give-up vote failed");
    } finally {
      setGiveUpVoting(false);
    }
  }, [showError, voteGiveUpYes]);

  const handleStartRematch = useCallback(async () => {
    setRematchPending(true);
    try {
      const ready = await startRematchVote();
      if (ready) {
        router.push(gamePathFromCode(ready.code));
      }
    } catch (err) {
      showError(err instanceof Error ? err.message : "Rematch failed");
    } finally {
      setRematchPending(false);
    }
  }, [router, showError, startRematchVote]);

  const handleVoteRematchYes = useCallback(async () => {
    setRematchVoting(true);
    try {
      const ready = await voteRematchYes();
      if (ready) {
        router.push(gamePathFromCode(ready.code));
      }
    } catch (err) {
      showError(err instanceof Error ? err.message : "Rematch failed");
    } finally {
      setRematchVoting(false);
    }
  }, [router, showError, voteRematchYes]);

  const handleRematchExpired = useCallback(() => {
    void expireRematchVote().catch(() => {
      // Server will mark consumed on next interaction if this fails.
    });
  }, [expireRematchVote]);

  const setGameQueryData = useCallback(
    (lobby: NonNullable<typeof game>) => {
      queryClient.setQueryData(trpc.game.get.queryKey(gameLookup), lobby);
      queryClient.setQueryData(
        trpc.game.get.queryKey({ code: lobby.code }),
        lobby,
      );
    },
    [gameLookup, queryClient, trpc.game.get],
  );

  const setReady = useMutation(
    trpc.game.setReady.mutationOptions({
      onSuccess: (lobby) => {
        setGameQueryData(lobby);
      },
      onError: (err) => showError(err.message),
    }),
  );

  const startGame = useMutation(
    trpc.game.start.mutationOptions({
      onSuccess: (lobby) => {
        setGameQueryData(lobby);
      },
      onError: (err) => showError(err.message),
    }),
  );

  const performAction = useMutation(
    trpc.game.action.mutationOptions({
      onMutate: () => {
        setFallbackActionPending(true);
      },
      onSettled: () => {
        setFallbackActionPending(false);
      },
      onSuccess: (lobby) => {
        setGameQueryData(lobby);
      },
      onError: (err) => showError(err.message),
    }),
  );

  const [diceRolling, setDiceRolling] = useState(false);
  const [loanOpenGate, setLoanOpenGate] = useState<string | null>(null);
  const diceRollBaselineRef = useRef<[number, number] | null>(null);

  const phase = gameState?.phase;
  const turnPlayerId = gameState
    ? gameState.players[gameState.currentTurnIndex]?.playerId
    : null;
  const canUseLoan =
    turnPlayerId === userId && (phase === "turn_end" || phase === "roll");
  const loanGate = `${turnPlayerId ?? ""}:${phase ?? ""}`;
  const loanOpen = canUseLoan && loanOpenGate === loanGate;
  const setLoanOpen = (open: boolean) => {
    setLoanOpenGate(open ? loanGate : null);
  };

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
        diceRollBaselineRef.current = gameState?.lastDiceRoll
          ? [...gameState.lastDiceRoll]
          : null;
        setDiceRolling(true);
      }

      try {
        if (roomJoined) {
          await emitAction(action);
        } else {
          performAction.mutate(
            { gameId: resolvedGameId!, action },
            {
              onError: () => {
                if (isDiceRoll) {
                  setDiceRolling(false);
                }
              },
            },
          );
        }
      } catch (err) {
        if (isDiceRoll) {
          setDiceRolling(false);
        }
        showError(err instanceof Error ? err.message : "Action failed");
      }
    },
    [
      resolvedGameId,
      roomJoined,
      emitAction,
      performAction,
      showError,
      gameState,
    ],
  );

  // Stop local "rolling" UI once a new dice result arrives or the roll phase ends.
  useEffect(() => {
    if (!diceRolling || !gameState) {
      return;
    }

    const current = gameState.lastDiceRoll;
    const baseline = diceRollBaselineRef.current;
    const rollChanged =
      !!current &&
      (!baseline || current[0] !== baseline[0] || current[1] !== baseline[1]);

    if (
      rollChanged ||
      (gameState.phase !== "roll" && gameState.phase !== "jail_decision")
    ) {
      setDiceRolling(false);
    }
  }, [diceRolling, gameState]);

  const isActionPending = roomJoined
    ? actionPending
    : performAction.isPending || fallbackActionPending;

  const {
    ref: fullscreenRef,
    isFullscreen,
    isSupported,
    toggleFullscreen,
  } = useGameFullscreen();
  const showFullscreenControls =
    isSupported && gameStatus === "IN_PROGRESS" && !!gameState;

  if (gameQuery.isLoading) {
    return (
      <div className="mx-auto max-w-5xl px-6 py-20">
        <div className="h-64 animate-pulse rounded-2xl bg-emerald-900/30" />
      </div>
    );
  }

  if (!game) {
    return (
      <div className="mx-auto max-w-3xl px-6 py-20 text-center">
        <p className="text-emerald-100">Game not found.</p>
        <Link
          href="/"
          className="mt-4 inline-block text-sm text-emerald-300 underline-offset-4 hover:underline"
        >
          Back to home
        </Link>
      </div>
    );
  }

  if (
    (game.status === "WAITING" || game.status === "IN_PROGRESS") &&
    !isTabLeader
  ) {
    return (
      <div className="mx-auto flex h-screen max-w-3xl flex-col items-center justify-center px-6 py-20 text-center">
        <h1 className="font-display text-3xl font-bold text-white">
          Game open in another tab
        </h1>
        <p className="mt-4 text-emerald-100/90">
          This game is already active in another browser tab. Only one tab can
          control the game at a time to avoid duplicate moves and extra sync
          traffic.
        </p>
        <button
          type="button"
          onClick={takeOver}
          className="mt-8 rounded-lg bg-white px-5 py-2.5 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-50"
        >
          Play in this tab instead
        </button>
        <Link
          href="/"
          className="mt-4 inline-block text-sm text-emerald-300 underline-offset-4 hover:underline"
        >
          Back to home
        </Link>
      </div>
    );
  }

  if (game.status === "IN_PROGRESS" && !game.isMember) {
    return (
      <div className="mx-auto flex h-screen max-w-3xl flex-col items-center justify-center px-6 py-20 text-center">
        <h1 className="font-display text-3xl font-bold text-white">
          Game is already in progress
        </h1>
        <p className="mt-4 text-emerald-100/90">
          This game is already in progress. Only current players can join.
        </p>
        <Link
          href="/"
          className="mt-4 inline-block text-sm text-emerald-300 underline-offset-4 hover:underline"
        >
          Back to home
        </Link>
      </div>
    );
  }

  const currentLobbyPlayer = game.players.find(
    (player) => player.userId === userId,
  );
  const allReady = game.players.every((player) => player.isReady);
  const canStart =
    game.isHost &&
    game.status === "WAITING" &&
    game.players.length >= 2 &&
    allReady;

  const state = game.state;
  const displayState = presentationState ?? state;
  const currentTurnPlayerId = state
    ? state.players[state.currentTurnIndex]?.playerId
    : null;
  const isMyTurn = currentTurnPlayerId === userId;
  const playerNameById = new Map(
    game.players.map((player) => [player.userId, player.user.name]),
  );
  const playerSeatById = new Map(
    game.players.map((player) => [player.userId, player.seat]),
  );
  const winnerName = state?.winnerId
    ? playerNameById.get(state.winnerId)
    : null;
  const isWinner = state?.winnerId === userId;
  const finishReason = state?.finishReason ?? "last_standing";
  const giveUpOpponentName = state
    ? getGiveUpOpponentName(state, userId, playerNameById)
    : null;
  const rematchEligible = isClientRematchEligible({
    isMember: game.isMember,
    status: game.status,
    finishedAt: game.finishedAt,
    rematchConsumedAt: game.rematchConsumedAt,
  });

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

      {giveUpConfirmOpen && giveUpOpponentName ? (
        <GiveUpConfirmDialog
          opponentName={giveUpOpponentName}
          onConfirm={() => void handleStartGiveUp()}
          onCancel={() => setGiveUpConfirmOpen(false)}
          pending={giveUpPending}
        />
      ) : null}

      {game.status === "IN_PROGRESS" && giveUpStatus.vote ? (
        <GiveUpVoteOverlay
          vote={giveUpStatus.vote}
          sessionUserId={userId}
          playerNames={playerNameById}
          onVoteYes={() => void handleVoteGiveUpYes()}
          voting={giveUpVoting}
          onExpired={handleGiveUpExpired}
        />
      ) : null}

      {game.status === "FINISHED" && rematchStatus.vote ? (
        <RematchVoteOverlay
          vote={rematchStatus.vote}
          sessionUserId={userId}
          playerNames={playerNameById}
          onVoteYes={() => void handleVoteRematchYes()}
          voting={rematchVoting}
          onExpired={handleRematchExpired}
        />
      ) : null}

      <div
        className={
          isFullscreen
            ? "mx-auto flex min-h-0 w-full max-w-none flex-1 flex-col px-3 py-2 sm:px-4 sm:py-3"
            : game.status === "IN_PROGRESS"
              ? "mx-auto flex h-dvh w-full max-w-384 flex-col gap-3 overflow-hidden px-4 py-3 sm:px-6 sm:py-4"
              : "mx-auto flex w-full max-w-384 flex-1 flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8"
        }
      >
        {!isFullscreen ? (
          <GameRoomHeader
            gameCode={game.code}
            status={game.status}
            state={state}
            playerNames={playerNameById}
            sessionUserId={userId}
            phaseLabels={phaseLabels}
            socketEnabled={socketEnabled}
            connected={connected}
            roomJoined={roomJoined}
            giveUpStatus={giveUpStatus}
            onCallGiveUp={handleCallGiveUp}
            giveUpPending={giveUpPending}
          />
        ) : null}

        {/* Waiting Room */}
        {game.status === "WAITING" ? (
          <section className="rounded-2xl border border-emerald-400/20 bg-emerald-950/50 p-6">
            <h2 className="text-lg font-semibold text-white">Waiting room</h2>
            <ul className="mt-4 space-y-2">
              {game.players.map((player) => (
                <li
                  key={player.id}
                  className="flex items-center justify-between rounded-lg bg-emerald-900/30 px-3 py-2"
                >
                  <div className="flex items-center gap-2">
                    {player.user.image ? (
                      <Image
                        src={player.user.image}
                        alt=""
                        width={24}
                        height={24}
                        className="rounded-full"
                      />
                    ) : (
                      <div className="h-6 w-6 rounded-full bg-emerald-800" />
                    )}
                    <span className="text-sm text-emerald-50">
                      {player.user.name}
                      {player.userId === game.hostId ? " (host)" : ""}
                    </span>
                  </div>
                  <span className="text-xs text-emerald-200/70">
                    {player.isReady ? "Ready" : "Not ready"}
                  </span>
                </li>
              ))}
            </ul>

            {currentLobbyPlayer ? (
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {game.isHost ? (
                  <button
                    type="button"
                    onClick={() =>
                      startGame.mutate({ gameId: resolvedGameId! })
                    }
                    disabled={!canStart || startGame.isPending}
                    className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-50 disabled:opacity-60"
                  >
                    {startGame.isPending ? "Starting..." : "Start game"}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      setReady.mutate({
                        gameId: resolvedGameId!,
                        isReady: !currentLobbyPlayer.isReady,
                      })
                    }
                    disabled={setReady.isPending}
                    className="rounded-lg border border-emerald-400/30 px-4 py-2 text-sm font-medium text-emerald-100 transition hover:bg-emerald-900/60 disabled:opacity-60"
                  >
                    {currentLobbyPlayer.isReady
                      ? "Mark not ready"
                      : "Mark ready"}
                  </button>
                )}
              </div>
            ) : !game.isMember ? (
              <div className="mt-4 space-y-3">
                {joinGame.isPending ? (
                  <p className="text-sm text-emerald-200/70">Joining game…</p>
                ) : null}
                {joinError ? (
                  <>
                    <p className="text-sm text-red-300">{joinError}</p>
                    <button
                      type="button"
                      onClick={() => {
                        joinAttemptedRef.current = false;
                        joinGame.mutate({ code: game.code });
                      }}
                      disabled={joinGame.isPending}
                      className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-50 disabled:opacity-60"
                    >
                      Try joining again
                    </button>
                  </>
                ) : null}
              </div>
            ) : null}
          </section>
        ) : null}

        {/* In Progress */}
        {game.status === "IN_PROGRESS" && state ? (
          <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 md:grid-cols-[minmax(0,18.5rem)_minmax(0,1fr)] md:gap-4">
            <section
              ref={sidebarRef}
              className="relative order-2 min-h-0 space-y-4 overflow-y-auto overscroll-contain pr-1 md:order-1"
            >
              <GameSidebar
                state={displayState ?? state}
                sessionUserId={userId}
                playerNames={playerNameById}
                playerSeats={playerSeatById}
                currentTurnPlayerId={currentTurnPlayerId}
                history={history}
                isActionPending={
                  isActionPending ||
                  (isAnimating && state.phase !== "debt_decision")
                }
                canUseLoan={canUseLoan}
                onOpenLoan={() => setLoanOpen(true)}
                dispatchAction={dispatchAction}
              />

              <DevLandingPicker
                state={state}
                isMyTurn={isMyTurn}
                isActionPending={isActionPending}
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
                  sessionUserId={userId}
                  visualPositions={visualPositions}
                  fillHeight
                  className="h-full w-full"
                  canRollDice={
                    isMyTurn &&
                    state.phase === "roll" &&
                    !(userId in state.jail) &&
                    !isAnimating
                  }
                  onRollDice={() => void dispatchAction({ type: "roll_dice" })}
                  rollDisabled={isActionPending || isAnimating}
                  selectedSpaceId={selectedSpaceId}
                  onSelectSpace={(spaceId) =>
                    setSelectedSpaceId((current) =>
                      current === spaceId ? null : spaceId,
                    )
                  }
                  bandOverlay={
                    isMyTurn &&
                    !isAnimating &&
                    state.phase === "turn_end" &&
                    !state.tradeDraft &&
                    !state.pendingTrade &&
                    state.players.some((p) => p.playerId === userId) ? (
                      <BoardEndTurnBand
                        open
                        isActionPending={isActionPending}
                        dispatchAction={dispatchAction}
                      />
                    ) : null
                  }
                />
                <div className="pointer-events-none absolute inset-0 z-50">
                  <BoardTurnActions
                    state={state}
                    sessionUserId={userId}
                    playerNames={playerNameById}
                    isMyTurn={isMyTurn}
                    isActionPending={isActionPending}
                    isAnimating={isAnimating}
                    activeEvent={activeEvent}
                    loanOpen={loanOpen}
                    onCloseLoan={() => setLoanOpen(false)}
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
                  sessionUserId={userId}
                  playerNames={playerNameById}
                  isActionPending={isActionPending}
                  dispatchAction={dispatchAction}
                  lastRaceResult={lastRaceResult}
                  onResultDismissed={handleRaceResultDismissed}
                />
              ) : null}
            </section>
          </div>
        ) : null}

        {/* Finished screen */}
        {game.status === "FINISHED" && state ? (
          <AnimatePresence>
            <motion.section
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ type: "spring", stiffness: 200, damping: 24 }}
              className="relative overflow-hidden rounded-2xl border p-8 text-center"
              style={{
                borderColor: isWinner ? "#d4af3780" : "#6b7280",
                background: isWinner
                  ? "linear-gradient(135deg, rgba(20,83,45,0.8) 0%, rgba(15,60,35,0.9) 100%)"
                  : "linear-gradient(135deg, rgba(30,30,30,0.85) 0%, rgba(10,10,20,0.9) 100%)",
              }}
            >
              {isWinner && <Confetti />}

              <div className="relative z-10">
                {isWinner ? (
                  <>
                    <motion.div
                      initial={{ scale: 0, rotate: -20 }}
                      animate={{ scale: 1, rotate: 0 }}
                      transition={{
                        type: "spring",
                        stiffness: 300,
                        damping: 18,
                        delay: 0.1,
                      }}
                      className="mb-4 text-6xl"
                    >
                      🏆
                    </motion.div>
                    <motion.p
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.25 }}
                      className="text-xs font-semibold tracking-[0.3em] text-amber-300/80 uppercase"
                    >
                      Victory
                    </motion.p>
                    <motion.h2
                      initial={{ opacity: 0, y: 16 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.35, type: "spring" }}
                      className="mt-3 text-4xl font-black text-white"
                      style={{ textShadow: "0 0 30px rgba(212,175,55,0.6)" }}
                    >
                      You win!
                    </motion.h2>
                    <motion.p
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: 0.5 }}
                      className="mt-2 text-emerald-200/80"
                    >
                      {finishReason === "give_up"
                        ? "The table gave up — you win."
                        : "Congratulations — you are the last player standing."}
                    </motion.p>
                  </>
                ) : (
                  <>
                    <motion.div
                      initial={{ scale: 0 }}
                      animate={{ scale: [0, 1.2, 1] }}
                      transition={{ delay: 0.1, duration: 0.5 }}
                      className="mb-4 text-5xl"
                    >
                      💀
                    </motion.div>
                    <p className="text-xs font-semibold tracking-[0.3em] text-slate-400 uppercase">
                      Game over
                    </p>
                    <h2 className="mt-3 text-3xl font-bold text-white">
                      {winnerName ? `${winnerName} wins!` : "Game finished"}
                    </h2>
                    <p className="mt-2 text-slate-300/70">
                      {finishReason === "give_up"
                        ? winnerName
                          ? `Players conceded. ${winnerName} wins.`
                          : "Players conceded."
                        : "Better luck next time."}
                    </p>
                  </>
                )}

                <ul className="mx-auto mt-8 max-w-md space-y-2 text-left">
                  {state.players
                    .slice()
                    .sort((a, b) => {
                      if (a.playerId === state.winnerId) return -1;
                      if (b.playerId === state.winnerId) return 1;
                      return b.cash - a.cash;
                    })
                    .map((player, rank) => {
                      const name =
                        playerNameById.get(player.playerId) ?? "Unknown";
                      const isGameWinner = player.playerId === state.winnerId;
                      const color = getPlayerColor(player.seat);

                      return (
                        <motion.li
                          key={player.playerId}
                          initial={{ opacity: 0, x: -20 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: 0.4 + rank * 0.08 }}
                          className="flex items-center gap-3 rounded-lg px-4 py-3"
                          style={{
                            background: isGameWinner
                              ? "rgba(212,175,55,0.12)"
                              : "rgba(255,255,255,0.05)",
                            border: isGameWinner
                              ? "1px solid rgba(212,175,55,0.3)"
                              : "1px solid rgba(255,255,255,0.06)",
                          }}
                        >
                          <span
                            className="text-sm font-bold text-white/40"
                            style={{ minWidth: 16 }}
                          >
                            #{rank + 1}
                          </span>
                          <PlayerPawn color={color} size="md" label={name} />
                          <span className="flex-1 text-sm font-medium text-white">
                            {name}
                            {isGameWinner ? " 🏆" : ""}
                            {player.bankrupt ? " · Bankrupt" : ""}
                          </span>
                          <span className="text-xs font-semibold text-white/60">
                            ${player.cash.toLocaleString()}
                          </span>
                        </motion.li>
                      );
                    })}
                </ul>

                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.8 }}
                  className="mt-8 flex flex-wrap items-center justify-center gap-3"
                >
                  {rematchEligible && !rematchStatus.vote ? (
                    <button
                      type="button"
                      onClick={() => void handleStartRematch()}
                      disabled={rematchPending || !roomJoined}
                      className="inline-flex items-center gap-2 rounded-lg border border-sky-400/40 bg-sky-500/20 px-6 py-2.5 text-sm font-semibold text-sky-50 transition hover:bg-sky-500/30 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {rematchPending ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : null}
                      Rematch
                    </button>
                  ) : null}
                  <Link
                    href="/"
                    className="inline-block rounded-lg bg-white px-6 py-2.5 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-50"
                  >
                    Back to home
                  </Link>
                </motion.div>
              </div>
            </motion.section>
          </AnimatePresence>
        ) : null}
      </div>
    </div>
  );
}
