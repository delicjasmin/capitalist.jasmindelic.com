import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Attributions — Capitalist",
  description: "Third-party sound and asset credits for Capitalist.",
};

export default function AttributionsPage() {
  return (
    <div className="min-h-screen bg-emerald-950 text-emerald-50">
      <div className="mx-auto max-w-2xl px-6 py-16">
        <p className="text-sm text-emerald-300/70">
          <Link href="/" className="hover:text-emerald-200">
            ← Home
          </Link>
        </p>
        <h1 className="font-display mt-6 text-3xl font-bold text-white">
          Attributions
        </h1>
        <p className="mt-3 text-emerald-100/80">
          Credit for third-party assets used in the game. Thank you to these
          creators.
        </p>

        <section className="mt-10 space-y-4 text-sm leading-relaxed text-emerald-100/90">
          <h2 className="text-lg font-semibold text-white">Sound effects</h2>
          <p>
            Game sound effects are from{" "}
            <a
              href="https://pixabay.com/sound-effects/"
              className="text-emerald-200 underline-offset-2 hover:underline"
              rel="noopener noreferrer"
              target="_blank"
            >
              Pixabay
            </a>
            , used under the{" "}
            <a
              href="https://pixabay.com/service/license-summary/"
              className="text-emerald-200 underline-offset-2 hover:underline"
              rel="noopener noreferrer"
              target="_blank"
            >
              Pixabay Content License
            </a>
            .
          </p>
          <p>Sounds by:</p>
          <ul className="list-disc space-y-2 pl-5">
            <li>
              <a
                href="https://pixabay.com/users/freesound_community-46691455/"
                className="text-emerald-200 underline-offset-2 hover:underline"
                rel="noopener noreferrer"
                target="_blank"
              >
                freesound_community
              </a>
            </li>
            <li>
              <a
                href="https://pixabay.com/users/universfield-28281460/"
                className="text-emerald-200 underline-offset-2 hover:underline"
                rel="noopener noreferrer"
                target="_blank"
              >
                Universfield
              </a>
            </li>
          </ul>
        </section>

        <section className="mt-10 space-y-4 text-sm leading-relaxed text-emerald-100/90">
          <h2 className="text-lg font-semibold text-white">Icons</h2>
          <p>
            Overlay accent icons are from{" "}
            <a
              href="https://game-icons.net/"
              className="text-emerald-200 underline-offset-2 hover:underline"
              rel="noopener noreferrer"
              target="_blank"
            >
              Game-icons.net
            </a>
            , licensed under{" "}
            <a
              href="https://creativecommons.org/licenses/by/3.0/"
              className="text-emerald-200 underline-offset-2 hover:underline"
              rel="noopener noreferrer"
              target="_blank"
            >
              CC BY 3.0
            </a>
            :
          </p>
          <ul className="list-disc space-y-2 pl-5">
            <li>
              <a
                href="https://game-icons.net/1x1/quoting/card-pickup.html"
                className="text-emerald-200 underline-offset-2 hover:underline"
                rel="noopener noreferrer"
                target="_blank"
              >
                Card pickup
              </a>{" "}
              by Quoting (Wildcard)
            </li>
            <li>
              <a
                href="https://game-icons.net/1x1/delapouite/robber.html"
                className="text-emerald-200 underline-offset-2 hover:underline"
                rel="noopener noreferrer"
                target="_blank"
              >
                Robber
              </a>{" "}
              by Delapouite (vault robbery)
            </li>
            <li>
              <a
                href="https://game-icons.net/1x1/delapouite/piggy-bank.html"
                className="text-emerald-200 underline-offset-2 hover:underline"
                rel="noopener noreferrer"
                target="_blank"
              >
                Piggy bank
              </a>{" "}
              by Delapouite (Bailout Fund)
            </li>
            <li>
              <a
                href="https://game-icons.net/1x1/delapouite/banging-gavel.html"
                className="text-emerald-200 underline-offset-2 hover:underline"
                rel="noopener noreferrer"
                target="_blank"
              >
                Banging gavel
              </a>{" "}
              by Delapouite (audit decision)
            </li>
            <li>
              <a
                href="https://game-icons.net/1x1/delapouite/shaking-hands.html"
                className="text-emerald-200 underline-offset-2 hover:underline"
                rel="noopener noreferrer"
                target="_blank"
              >
                Shaking hands
              </a>{" "}
              by Delapouite (successful bribe)
            </li>
            <li>
              <a
                href="https://game-icons.net/1x1/delapouite/receive-money.html"
                className="text-emerald-200 underline-offset-2 hover:underline"
                rel="noopener noreferrer"
                target="_blank"
              >
                Receive money
              </a>{" "}
              by Delapouite (tax decision)
            </li>
          </ul>
        </section>

        <footer className="mt-12 border-t border-emerald-400/20 pt-6 text-xs text-emerald-300/50">
          <Link href="/rules" className="hover:text-emerald-200">
            Game rules
          </Link>
          <span className="mx-2">·</span>
          <Link href="/terms" className="hover:text-emerald-200">
            Terms of use
          </Link>
        </footer>
      </div>
    </div>
  );
}
