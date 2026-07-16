import { GameLobby } from "../components/game-lobby";
import { GoogleSignIn } from "../components/google-sign-in";
import Link from "next/link";

export default function Home() {
  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-emerald-900">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(255,255,255,0.08),transparent_55%)]" />
      <div className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(45deg,transparent,transparent_12px,rgba(0,0,0,0.15)_12px,rgba(0,0,0,0.15)_24px)] opacity-20" />

      <main className="relative z-10 mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-6 py-16 text-center sm:py-20">
        <p className="mb-4 text-sm font-semibold tracking-[0.3em] text-emerald-200/80 uppercase">
          Board game
        </p>

        <h1 className="font-display text-5xl font-bold tracking-tight text-white sm:text-6xl">
          Capitalist
        </h1>

        <p className="mt-6 max-w-lg text-lg leading-relaxed text-emerald-100/90">
          Buy properties, collect rent, and bankrupt your rivals. An original
          property-trading board game for the web.
        </p>

        <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
          {["Buy", "Build", "Bankrupt"].map((step, i) => (
            <span
              key={step}
              className="rounded-full border border-emerald-400/30 bg-emerald-950/40 px-4 py-1.5 text-sm font-medium text-emerald-100"
            >
              {i + 1}. {step}
            </span>
          ))}
        </div>

        <div className="mt-14 flex w-full flex-col items-center">
          <GoogleSignIn />
          <GameLobby />
        </div>
      </main>

      <footer className="relative z-10 shrink-0 px-6 pb-6 pt-4 text-center text-xs text-emerald-300/50">
        <p>
          <Link href="/rules" className="hover:text-emerald-200">
            Rules
          </Link>
          <span className="mx-2">·</span>
          <Link href="/terms" className="hover:text-emerald-200">
            Terms
          </Link>
          <span className="mx-2">·</span>
          <Link href="/attributions" className="hover:text-emerald-200">
            Attributions
          </Link>
        </p>
        <p className="mt-2">
          Not affiliated with Hasbro or any trademarked property-trading board
          game.
        </p>
      </footer>
    </div>
  );
}
