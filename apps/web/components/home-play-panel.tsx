"use client";

import { GoogleSignIn } from "@/components/google-sign-in";
import { loadLocalMatch } from "@/lib/local-game/idb";
import { useTRPC } from "@/trpc/client";
import { authClient } from "@repo/auth/client";
import { gamePathFromCode } from "@repo/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Bot, MonitorSmartphone, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type PlayMode = "online" | "local";

export function HomePlayPanel() {
  const trpc = useTRPC();
  const router = useRouter();
  const { data: session, isPending } = authClient.useSession();
  const [mode, setMode] = useState<PlayMode>("online");
  const [joinCode, setJoinCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [localResume, setLocalResume] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void loadLocalMatch().then((match) => {
      if (!cancelled) {
        setLocalResume(
          Boolean(
            match &&
            (match.status === "IN_PROGRESS" || match.status === "WAITING"),
          ),
        );
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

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
      onError: (err) => setError(err.message),
    }),
  );

  const joinGame = useMutation(
    trpc.game.join.mutationOptions({
      onSuccess: (lobby) => {
        setError(null);
        setJoinCode("");
        router.push(gamePathFromCode(lobby.code));
      },
      onError: (err) => setError(err.message),
    }),
  );

  const activeGame = activeGameQuery.data;

  return (
    <div className="mt-10 w-full max-w-md">
      <div className="flex justify-center">
        <div
          className="inline-flex rounded-xl border border-emerald-400/25 bg-emerald-950/50 p-1"
          role="tablist"
          aria-label="Play mode"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "online"}
            onClick={() => setMode("online")}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition duration-200 ${
              mode === "online"
                ? "bg-white text-emerald-950 shadow-sm"
                : "text-emerald-100/70 hover:text-white"
            }`}
          >
            Online
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "local"}
            onClick={() => setMode("local")}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition duration-200 ${
              mode === "local"
                ? "bg-white text-emerald-950 shadow-sm"
                : "text-emerald-100/70 hover:text-white"
            }`}
          >
            Local
          </button>
        </div>
      </div>

      <div className="mt-5 flex h-72 items-center justify-center rounded-2xl border border-emerald-400/20 bg-emerald-950/50 px-5 py-5 shadow-lg">
        {isPending ? (
          <div className="flex flex-col items-center gap-3" aria-hidden>
            <div className="h-12 w-56 animate-pulse rounded-lg bg-emerald-900/40" />
            <div className="h-4 w-44 animate-pulse rounded bg-emerald-900/30" />
          </div>
        ) : mode === "local" ? (
          <div
            key="local"
            className="fade-rise flex w-full flex-col items-center text-center"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-emerald-400/30 bg-emerald-900/50">
                <MonitorSmartphone className="h-5 w-5 text-emerald-100" />
              </div>
              <h2 className="text-lg font-semibold text-white">Local game</h2>
            </div>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-emerald-100/75">
              Play with friends and/or bots on this device.
              <br />
              No account required.
            </p>

            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/20 bg-emerald-900/40 px-3 py-1 text-xs text-emerald-100/85">
                <Bot className="h-3.5 w-3.5" />
                Bots
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/20 bg-emerald-900/40 px-3 py-1 text-xs text-emerald-100/85">
                <Users className="h-3.5 w-3.5" />
                Hotseat
              </span>
            </div>

            <Link
              href="/local"
              className="mt-5 flex h-12 w-full items-center justify-center rounded-lg bg-white px-4 text-sm font-semibold text-emerald-950 shadow-md transition hover:bg-emerald-50 hover:shadow-lg"
            >
              {localResume ? "Resume local game" : "Start local game"}
            </Link>
          </div>
        ) : !session?.user ? (
          <div
            key="signed-out"
            className="fade-rise flex flex-col items-center text-center"
          >
            <GoogleSignIn />
          </div>
        ) : activeGame ? (
          <div
            key="active"
            className="fade-rise flex w-full flex-col items-center text-center"
          >
            <GoogleSignIn />

            <h2 className="mt-5 text-lg font-semibold text-white">Your game</h2>
            <p className="mt-1.5 text-sm text-emerald-100/80">
              You are already in game{" "}
              <span className="font-mono tracking-widest text-white">
                {activeGame.code}
              </span>{" "}
              (
              {activeGame.status === "WAITING"
                ? "waiting in lobby"
                : activeGame.status === "IN_PROGRESS"
                  ? "in progress"
                  : "finished"}
              ).
            </p>
            <Link
              href={gamePathFromCode(activeGame.code)}
              className="mt-5 flex h-12 w-full items-center justify-center rounded-lg bg-white px-4 text-sm font-semibold text-emerald-950 shadow-md transition hover:bg-emerald-50 hover:shadow-lg"
            >
              Rejoin game
            </Link>
          </div>
        ) : (
          <div
            key="lobby"
            className="fade-rise flex w-full flex-col items-center text-center"
          >
            <GoogleSignIn />

            <button
              type="button"
              onClick={() => createGame.mutate()}
              disabled={createGame.isPending}
              className="mt-4 flex h-12 w-full items-center justify-center rounded-lg bg-white px-4 text-sm font-semibold text-emerald-950 shadow-md transition hover:bg-emerald-50 hover:shadow-lg disabled:opacity-60"
            >
              {createGame.isPending ? "Creating…" : "Create game"}
            </button>

            <div className="mt-3 w-full rounded-xl border border-dashed border-emerald-400/35 bg-emerald-900/35 p-3.5 text-left">
              <h2 className="text-xs font-semibold tracking-wide text-emerald-100/90 uppercase">
                Have a code?
              </h2>
              <form
                className="mt-2 flex gap-2"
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
                  placeholder="ABC123"
                  className="min-w-0 flex-1 rounded-lg border border-emerald-400/20 bg-emerald-950/50 px-3 py-2.5 text-sm tracking-widest text-white uppercase outline-none placeholder:text-emerald-200/35 focus:border-emerald-300/50"
                />
                <button
                  type="submit"
                  disabled={joinGame.isPending}
                  className="rounded-lg border border-emerald-300/40 bg-emerald-800/50 px-4 py-2.5 text-sm font-medium text-emerald-50 transition hover:bg-emerald-800/80 disabled:opacity-60"
                >
                  {joinGame.isPending ? "…" : "Join"}
                </button>
              </form>
            </div>

            {error ? (
              <p className="mt-3 text-sm text-red-300">{error}</p>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
