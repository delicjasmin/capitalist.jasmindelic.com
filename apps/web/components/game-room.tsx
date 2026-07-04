"use client";

import { useGameSocket } from "@/hooks/use-game-socket";
import { useTRPC } from "@/trpc/client";
import { authClient } from "@repo/auth/client";
import { BOARD_SPACES } from "@repo/shared";
import type { GameAction, TurnPhase } from "@repo/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";

interface GameRoomProps {
  gameId: string;
}

const phaseLabels: Record<TurnPhase, string> = {
  roll: "Roll dice",
  buy_decision: "Buy or pass",
  turn_end: "End turn",
  finished: "Game over",
};

export function GameRoom({ gameId }: GameRoomProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: session } = authClient.useSession();
  const [error, setError] = useState<string | null>(null);
  const [fallbackActionPending, setFallbackActionPending] = useState(false);
  const socketConnectedRef = useRef(false);

  const gameQuery = useQuery({
    ...trpc.game.get.queryOptions({ gameId }),
    enabled: !!session?.user,
    refetchInterval: (query) => {
      const status = query.state.data?.status;

      if (status === "FINISHED") {
        return false;
      }

      if (status === "IN_PROGRESS") {
        return socketConnectedRef.current ? false : 3000;
      }

      return status ? 2000 : false;
    },
  });

  const gameStatus = gameQuery.data?.status;
  const socketEnabled = gameStatus === "IN_PROGRESS";
  const { connected, actionPending, emitAction } = useGameSocket(
    gameId,
    socketEnabled,
  );
  socketConnectedRef.current = connected;

  const invalidateGame = async () => {
    await queryClient.invalidateQueries({
      queryKey: trpc.game.get.queryKey({ gameId }),
    });
  };

  const setReady = useMutation(
    trpc.game.setReady.mutationOptions({
      onSuccess: async () => {
        setError(null);
        await invalidateGame();
      },
      onError: (err) => setError(err.message),
    }),
  );

  const startGame = useMutation(
    trpc.game.start.mutationOptions({
      onSuccess: async () => {
        setError(null);
        await invalidateGame();
      },
      onError: (err) => setError(err.message),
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
      onSuccess: async () => {
        setError(null);
        await invalidateGame();
      },
      onError: (err) => setError(err.message),
    }),
  );

  if (!session?.user) {
    return (
      <div className="mx-auto max-w-3xl px-6 py-20 text-center">
        <p className="text-emerald-100">Sign in to join this game.</p>
        <Link
          href="/"
          className="mt-4 inline-block text-sm text-emerald-300 underline-offset-4 hover:underline"
        >
          Back to home
        </Link>
      </div>
    );
  }

  if (gameQuery.isLoading) {
    return (
      <div className="mx-auto max-w-5xl px-6 py-20">
        <div className="h-64 animate-pulse rounded-2xl bg-emerald-900/30" />
      </div>
    );
  }

  const game = gameQuery.data;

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

  const currentLobbyPlayer = game.players.find(
    (player) => player.userId === session.user.id,
  );
  const allReady = game.players.every((player) => player.isReady);
  const canStart =
    game.isHost &&
    game.status === "WAITING" &&
    game.players.length >= 2 &&
    allReady;

  const state = game.state;
  const currentTurnPlayerId = state
    ? state.players[state.currentTurnIndex]?.playerId
    : null;
  const isMyTurn = currentTurnPlayerId === session.user.id;
  const myEnginePlayer = state?.players.find(
    (player) => player.playerId === session.user.id,
  );

  const playerNameById = new Map(
    game.players.map((player) => [player.userId, player.user.name]),
  );
  const winnerName = state?.winnerId
    ? playerNameById.get(state.winnerId)
    : null;
  const isWinner = state?.winnerId === session.user.id;

  const dispatchAction = async (action: GameAction) => {
    if (connected) {
      try {
        setError(null);
        await emitAction(action);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Action failed");
      }
      return;
    }

    performAction.mutate({ gameId, action });
  };

  const isActionPending =
    connected ? actionPending : performAction.isPending || fallbackActionPending;

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-6 py-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            href="/"
            className="text-sm text-emerald-300/70 underline-offset-4 hover:text-emerald-200 hover:underline"
          >
            Back to home
          </Link>
          <h1 className="mt-2 text-2xl font-bold text-white">
            Game {game.code}
          </h1>
          <p className="text-sm text-emerald-200/70">
            {game.status === "FINISHED" ? "Finished" : game.status}
          </p>
          {game.status === "IN_PROGRESS" ? (
            <p className="text-xs text-emerald-300/60">
              {connected ? "Live sync connected" : "Connecting to live sync..."}
            </p>
          ) : null}
        </div>
        {state && game.status !== "FINISHED" ? (
          <div className="rounded-xl border border-emerald-400/20 bg-emerald-950/50 px-4 py-3 text-right">
            <p className="text-xs tracking-wider text-emerald-300/70 uppercase">
              Turn {state.turnNumber}
            </p>
            <p className="text-sm font-medium text-emerald-50">
              {phaseLabels[state.phase]}
            </p>
            {state.lastDiceRoll ? (
              <p className="text-xs text-emerald-200/60">
                Last roll: {state.lastDiceRoll[0]} + {state.lastDiceRoll[1]}
              </p>
            ) : null}
          </div>
        ) : null}
      </div>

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
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  setReady.mutate({
                    gameId,
                    isReady: !currentLobbyPlayer.isReady,
                  })
                }
                disabled={setReady.isPending}
                className="rounded-lg border border-emerald-400/30 px-4 py-2 text-sm font-medium text-emerald-100 transition hover:bg-emerald-900/60 disabled:opacity-60"
              >
                {currentLobbyPlayer.isReady ? "Mark not ready" : "Mark ready"}
              </button>
              {game.isHost ? (
                <button
                  type="button"
                  onClick={() => startGame.mutate({ gameId })}
                  disabled={!canStart || startGame.isPending}
                  className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-50 disabled:opacity-60"
                >
                  {startGame.isPending ? "Starting..." : "Start game"}
                </button>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : null}

      {game.status === "IN_PROGRESS" && state ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <section className="space-y-4">
            <div className="rounded-2xl border border-emerald-400/20 bg-emerald-950/50 p-5">
              <h2 className="text-lg font-semibold text-white">Players</h2>
              <ul className="mt-3 space-y-2">
                {state.players.map((player) => {
                  const name = playerNameById.get(player.playerId) ?? "Unknown";
                  const isCurrent = player.playerId === currentTurnPlayerId;

                  return (
                    <li
                      key={player.playerId}
                      className={`rounded-lg px-3 py-2 ${
                        isCurrent
                          ? "bg-emerald-800/60 ring-1 ring-emerald-300/40"
                          : "bg-emerald-900/30"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-emerald-50">
                          {name}
                          {isCurrent ? " (turn)" : ""}
                        </span>
                        <span className="text-xs text-emerald-200/70">
                          ${player.cash}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-emerald-200/60">
                        Space {player.position}
                        {player.bankrupt ? " · Bankrupt" : ""}
                      </p>
                    </li>
                  );
                })}
              </ul>
            </div>

            {isMyTurn && myEnginePlayer && !myEnginePlayer.bankrupt ? (
              <div className="rounded-2xl border border-emerald-400/20 bg-emerald-950/50 p-5">
                <h2 className="text-lg font-semibold text-white">
                  Your actions
                </h2>
                <div className="mt-3 flex flex-wrap gap-2">
                  {state.phase === "roll" ? (
                    <ActionButton
                      label={isActionPending ? "Rolling..." : "Roll dice"}
                      disabled={isActionPending}
                      onClick={() => dispatchAction({ type: "roll_dice" })}
                    />
                  ) : null}
                  {state.phase === "buy_decision" ? (
                    <>
                      <ActionButton
                        label="Buy property"
                        disabled={isActionPending}
                        onClick={() => dispatchAction({ type: "buy_property" })}
                      />
                      <ActionButton
                        label="Pass"
                        disabled={isActionPending}
                        onClick={() =>
                          dispatchAction({ type: "pass_property" })
                        }
                        variant="secondary"
                      />
                    </>
                  ) : null}
                  {state.phase === "turn_end" ? (
                    <ActionButton
                      label="End turn"
                      disabled={isActionPending}
                      onClick={() => dispatchAction({ type: "end_turn" })}
                    />
                  ) : null}
                </div>
              </div>
            ) : (
              <p className="rounded-2xl border border-emerald-400/10 bg-emerald-950/30 px-4 py-3 text-sm text-emerald-200/70">
                {myEnginePlayer?.bankrupt
                  ? "You are bankrupt."
                  : "Waiting for another player..."}
              </p>
            )}
          </section>

          <section className="rounded-2xl border border-emerald-400/20 bg-emerald-950/50 p-5">
            <h2 className="text-lg font-semibold text-white">Board</h2>
            <ul className="mt-3 max-h-128 space-y-1 overflow-y-auto pr-1">
              {BOARD_SPACES.map((space) => {
                const ownerId = state.ownership[space.id];
                const ownerName = ownerId ? playerNameById.get(ownerId) : null;
                const occupants = state.players.filter(
                  (player) => player.position === space.index,
                );

                return (
                  <li
                    key={space.id}
                    className={`rounded-md px-3 py-2 text-sm ${
                      occupants.length > 0
                        ? "bg-emerald-800/50"
                        : "bg-emerald-900/20"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="font-medium text-emerald-50">
                          {space.index}. {space.name}
                        </span>
                        {ownerName ? (
                          <p className="text-xs text-emerald-200/60">
                            Owned by {ownerName}
                          </p>
                        ) : null}
                        {occupants.length > 0 ? (
                          <p className="text-xs text-emerald-300">
                            Here:{" "}
                            {occupants
                              .map(
                                (player) =>
                                  playerNameById.get(player.playerId) ??
                                  "Unknown",
                              )
                              .join(", ")}
                          </p>
                        ) : null}
                      </div>
                      {space.price ? (
                        <span className="shrink-0 text-xs text-emerald-200/50">
                          ${space.price}
                        </span>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      ) : null}

      {game.status === "FINISHED" && state ? (
        <section className="rounded-2xl border border-amber-400/30 bg-emerald-950/60 p-8 text-center">
          <p className="text-sm font-semibold tracking-[0.2em] text-amber-200/80 uppercase">
            Game over
          </p>
          <h2 className="mt-3 text-3xl font-bold text-white">
            {winnerName ? `${winnerName} wins!` : "Game finished"}
          </h2>
          {isWinner ? (
            <p className="mt-2 text-emerald-200/80">
              Congratulations — you are the last player standing.
            </p>
          ) : winnerName ? (
            <p className="mt-2 text-emerald-200/80">
              Better luck next time.
            </p>
          ) : null}

          <ul className="mx-auto mt-8 max-w-md space-y-2 text-left">
            {state.players.map((player) => {
              const name = playerNameById.get(player.playerId) ?? "Unknown";
              const isGameWinner = player.playerId === state.winnerId;

              return (
                <li
                  key={player.playerId}
                  className={`flex items-center justify-between rounded-lg px-4 py-3 ${
                    isGameWinner
                      ? "bg-amber-500/15 ring-1 ring-amber-300/30"
                      : "bg-emerald-900/30"
                  }`}
                >
                  <span className="text-sm font-medium text-emerald-50">
                    {name}
                    {isGameWinner ? " · Winner" : ""}
                    {player.bankrupt ? " · Bankrupt" : ""}
                  </span>
                  <span className="text-xs text-emerald-200/70">
                    ${player.cash}
                  </span>
                </li>
              );
            })}
          </ul>

          <Link
            href="/"
            className="mt-8 inline-block rounded-lg bg-white px-5 py-2.5 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-50"
          >
            Back to home
          </Link>
        </section>
      ) : null}

      {error ? <p className="text-sm text-red-300">{error}</p> : null}
    </div>
  );
}

function ActionButton({
  label,
  onClick,
  disabled,
  variant = "primary",
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  variant?: "primary" | "secondary";
}) {
  const className =
    variant === "primary"
      ? "rounded-lg bg-white px-4 py-2 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-50 disabled:opacity-60"
      : "rounded-lg border border-emerald-400/30 px-4 py-2 text-sm font-medium text-emerald-100 transition hover:bg-emerald-900/60 disabled:opacity-60";

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={className}
    >
      {label}
    </button>
  );
}
