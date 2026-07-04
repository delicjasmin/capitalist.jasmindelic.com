"use client";

import { authClient } from "@repo/auth/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Image from "next/image";
import { useState } from "react";
import { useTRPC } from "../trpc/client";

export function GameLobby() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: session } = authClient.useSession();
  const [gameId, setGameId] = useState<string | null>(null);
  const [joinCode, setJoinCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  const lobbyQuery = useQuery({
    ...trpc.game.get.queryOptions({ gameId: gameId! }),
    enabled: !!gameId && !!session?.user,
    refetchInterval: 3000,
  });

  const invalidateLobby = async (id: string) => {
    await queryClient.invalidateQueries({
      queryKey: trpc.game.get.queryKey({ gameId: id }),
    });
  };

  const createGame = useMutation(
    trpc.game.create.mutationOptions({
      onSuccess: async (lobby) => {
        setError(null);
        setGameId(lobby.id);
        await invalidateLobby(lobby.id);
      },
      onError: (err) => {
        setError(err.message);
      },
    }),
  );

  const joinGame = useMutation(
    trpc.game.join.mutationOptions({
      onSuccess: async (lobby) => {
        setError(null);
        setJoinCode("");
        setGameId(lobby.id);
        await invalidateLobby(lobby.id);
      },
      onError: (err) => {
        setError(err.message);
      },
    }),
  );

  const setReady = useMutation(
    trpc.game.setReady.mutationOptions({
      onSuccess: async (lobby) => {
        setError(null);
        await invalidateLobby(lobby.id);
      },
      onError: (err) => {
        setError(err.message);
      },
    }),
  );

  const startGame = useMutation(
    trpc.game.start.mutationOptions({
      onSuccess: async (lobby) => {
        setError(null);
        await invalidateLobby(lobby.id);
      },
      onError: (err) => {
        setError(err.message);
      },
    }),
  );

  if (!session?.user) {
    return null;
  }

  const lobby = lobbyQuery.data;
  const currentPlayer = lobby?.players.find(
    (player) => player.userId === session.user.id,
  );
  const allReady =
    lobby?.players.every((player) => player.isReady) ?? false;
  const canStart =
    lobby?.isHost &&
    lobby.status === "WAITING" &&
    (lobby.players.length ?? 0) >= 2 &&
    allReady;

  return (
    <div className="mt-10 w-full max-w-md rounded-2xl border border-emerald-400/20 bg-emerald-950/50 p-6 text-left shadow-lg">
      <h2 className="text-lg font-semibold text-white">Game lobby</h2>

      {!gameId ? (
        <div className="mt-4 space-y-4">
          <button
            type="button"
            onClick={() => createGame.mutate()}
            disabled={createGame.isPending}
            className="w-full rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-50 disabled:opacity-60"
          >
            {createGame.isPending ? "Creating..." : "Create game"}
          </button>

          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (joinCode.trim().length !== 6) {
                setError("Enter a 6-character game code");
                return;
              }

              joinGame.mutate({ code: joinCode.trim().toUpperCase() });
            }}
          >
            <input
              value={joinCode}
              onChange={(event) =>
                setJoinCode(event.target.value.toUpperCase())
              }
              maxLength={6}
              placeholder="Game code"
              className="min-w-0 flex-1 rounded-lg border border-emerald-400/20 bg-emerald-900/40 px-3 py-2.5 text-sm uppercase tracking-widest text-white placeholder:text-emerald-200/40 outline-none focus:border-emerald-300/50"
            />
            <button
              type="submit"
              disabled={joinGame.isPending}
              className="rounded-lg border border-emerald-400/30 px-4 py-2.5 text-sm font-medium text-emerald-100 transition hover:bg-emerald-900/60 disabled:opacity-60"
            >
              {joinGame.isPending ? "..." : "Join"}
            </button>
          </form>
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          {lobbyQuery.isLoading ? (
            <div className="h-24 animate-pulse rounded-lg bg-emerald-900/30" />
          ) : lobby ? (
            <>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-wider text-emerald-300/70">
                    Game code
                  </p>
                  <p className="font-mono text-2xl font-bold tracking-[0.25em] text-white">
                    {lobby.code}
                  </p>
                </div>
                <span className="rounded-full border border-emerald-400/30 px-3 py-1 text-xs font-medium text-emerald-100">
                  {lobby.status}
                </span>
              </div>

              <ul className="space-y-2">
                {lobby.players.map((player) => (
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
                        {player.userId === lobby.hostId ? " (host)" : ""}
                      </span>
                    </div>
                    <span
                      className={`text-xs font-medium ${
                        player.isReady
                          ? "text-emerald-300"
                          : "text-emerald-200/50"
                      }`}
                    >
                      {player.isReady ? "Ready" : "Not ready"}
                    </span>
                  </li>
                ))}
              </ul>

              {lobby.status === "WAITING" && currentPlayer ? (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setReady.mutate({
                        gameId: lobby.id,
                        isReady: !currentPlayer.isReady,
                      })
                    }
                    disabled={setReady.isPending}
                    className="rounded-lg border border-emerald-400/30 px-4 py-2 text-sm font-medium text-emerald-100 transition hover:bg-emerald-900/60 disabled:opacity-60"
                  >
                    {currentPlayer.isReady ? "Mark not ready" : "Mark ready"}
                  </button>

                  {lobby.isHost ? (
                    <button
                      type="button"
                      onClick={() => startGame.mutate({ gameId: lobby.id })}
                      disabled={!canStart || startGame.isPending}
                      className="rounded-lg bg-white px-4 py-2 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-50 disabled:opacity-60"
                    >
                      {startGame.isPending ? "Starting..." : "Start game"}
                    </button>
                  ) : null}
                </div>
              ) : null}

              {lobby.status === "IN_PROGRESS" && lobby.state ? (
                <p className="text-sm text-emerald-100/80">
                  Game started — turn {lobby.state.turnNumber},{" "}
                  {lobby.players.length} players on the board.
                </p>
              ) : null}

              <button
                type="button"
                onClick={() => {
                  setGameId(null);
                  setError(null);
                }}
                className="text-sm text-emerald-200/60 underline-offset-4 hover:text-emerald-100 hover:underline"
              >
                Leave lobby view
              </button>
            </>
          ) : (
            <p className="text-sm text-emerald-200/70">
              Could not load lobby. It may have been removed.
            </p>
          )}
        </div>
      )}

      {error ? (
        <p className="mt-4 text-sm text-red-300">{error}</p>
      ) : null}
    </div>
  );
}
