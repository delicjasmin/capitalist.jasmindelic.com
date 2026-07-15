"use client";

import { useTRPC } from "@/trpc/client";
import { authClient } from "@repo/auth/client";
import { gamePathFromCode } from "@repo/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export function GameLobby() {
  const trpc = useTRPC();
  const router = useRouter();
  const { data: session } = authClient.useSession();
  const [joinCode, setJoinCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  const activeGameQuery = useQuery({
    ...trpc.game.activeForMe.queryOptions(),
    enabled: !!session?.user,
  });

  const createGame = useMutation(
    trpc.game.create.mutationOptions({
      onSuccess: (lobby) => {
        setError(null);
        router.push(gamePathFromCode(lobby.code));
      },
      onError: (err) => {
        setError(err.message);
      },
    }),
  );

  const joinGame = useMutation(
    trpc.game.join.mutationOptions({
      onSuccess: (lobby) => {
        setError(null);
        setJoinCode("");
        router.push(gamePathFromCode(lobby.code));
      },
      onError: (err) => {
        setError(err.message);
      },
    }),
  );

  if (!session?.user) {
    return null;
  }

  const activeGame = activeGameQuery.data;

  if (activeGame) {
    const statusLabel =
      activeGame.status === "WAITING"
        ? "waiting in lobby"
        : activeGame.status === "IN_PROGRESS"
          ? "in progress"
          : "finished";

    return (
      <div className="mt-10 w-full max-w-md rounded-2xl border border-emerald-400/20 bg-emerald-950/50 p-6 text-left shadow-lg">
        <h2 className="text-lg font-semibold text-white">Your game</h2>
        <p className="mt-2 text-sm text-emerald-100/80">
          You are already in game{" "}
          <span className="font-mono tracking-widest text-white">
            {activeGame.code}
          </span>{" "}
          ({statusLabel}).
        </p>
        <Link
          href={gamePathFromCode(activeGame.code)}
          className="mt-5 inline-flex w-full items-center justify-center rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-50"
        >
          Rejoin game
        </Link>
        <p className="mt-4 text-xs text-emerald-200/60">
          Finish or leave that game before creating or joining another one.
        </p>
      </div>
    );
  }

  return (
    <div className="mt-10 w-full max-w-md rounded-2xl border border-emerald-400/20 bg-emerald-950/50 p-6 text-left shadow-lg">
      <h2 className="text-lg font-semibold text-white">Game lobby</h2>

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
            onChange={(event) => setJoinCode(event.target.value.toUpperCase())}
            maxLength={6}
            placeholder="Game code"
            className="min-w-0 flex-1 rounded-lg border border-emerald-400/20 bg-emerald-900/40 px-3 py-2.5 text-sm tracking-widest text-white uppercase outline-none placeholder:text-emerald-200/40 focus:border-emerald-300/50"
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

      {error ? <p className="mt-4 text-sm text-red-300">{error}</p> : null}
    </div>
  );
}
