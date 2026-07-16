import Link from "next/link";

export const metadata = {
  title: "Terms — Capitalist",
  description: "Terms of use for Capitalist",
};

export default function TermsPage() {
  return (
    <div className="min-h-dvh bg-emerald-900 text-emerald-50">
      <div className="mx-auto max-w-2xl px-6 py-12">
        <Link
          href="/"
          className="text-sm font-medium text-emerald-300/80 hover:text-white"
        >
          ← Home
        </Link>

        <h1 className="font-display mt-6 text-4xl font-bold text-white">
          Terms of use
        </h1>
        <p className="mt-3 text-sm text-emerald-200/60">
          Last updated: July 2026
        </p>

        <section className="mt-10 space-y-6 text-sm leading-relaxed text-emerald-100/90">
          <div>
            <h2 className="text-lg font-semibold text-white">1. The game</h2>
            <p className="mt-2">
              <strong>Capitalist</strong> is an original online board game. It is
              a work of fiction and entertainment. It is not affiliated with,
              endorsed by, or connected to Hasbro, Parker Brothers, or any
              other company that publishes property-trading board games under
              registered trademarks.
            </p>
          </div>

          <div>
            <h2 className="text-lg font-semibold text-white">
              2. No warranty
            </h2>
            <p className="mt-2">
              The game is provided &ldquo;as is&rdquo; without warranty of any
              kind. We do not guarantee uninterrupted service, bug-free play, or
              preservation of game data. You use the service at your own risk.
            </p>
          </div>

          <div>
            <h2 className="text-lg font-semibold text-white">
              3. Accounts & conduct
            </h2>
            <p className="mt-2">
              You are responsible for activity on your account. Do not harass
              other players, attempt to cheat, exploit bugs for unfair advantage,
              or disrupt the service. We may suspend access for abuse.
            </p>
          </div>

          <div>
            <h2 className="text-lg font-semibold text-white">
              4. Intellectual property
            </h2>
            <p className="mt-2">
              The Capitalist name, board artwork, card text, and software are
              owned by the project authors. You may not copy, scrape, or
              commercially reuse game assets without permission. Game mechanics
              and ideas are not proprietary to any single publisher; our
              expression of those mechanics (names, art, text, and code) is.
            </p>
          </div>

          <div>
            <h2 className="text-lg font-semibold text-white">
              5. Limitation of liability
            </h2>
            <p className="mt-2">
              To the fullest extent permitted by law, the authors and operators
              of Capitalist are not liable for any indirect, incidental, or
              consequential damages arising from use of the game.
            </p>
          </div>

          <div>
            <h2 className="text-lg font-semibold text-white">6. Changes</h2>
            <p className="mt-2">
              Rules, features, and these terms may change as the game evolves.
              Continued use after changes constitutes acceptance of the updated
              terms.
            </p>
          </div>

          <div>
            <h2 className="text-lg font-semibold text-white">7. Contact</h2>
            <p className="mt-2">
              For questions about these terms, contact the site operator through
              the channels listed on the deployment host.
            </p>
          </div>
        </section>

        <footer className="mt-12 border-t border-emerald-400/20 pt-6 text-xs text-emerald-300/50">
          <Link href="/rules" className="hover:text-emerald-200">
            Game rules
          </Link>
          <span className="mx-2">·</span>
          <Link href="/attributions" className="hover:text-emerald-200">
            Attributions
          </Link>
          <span className="mx-2">·</span>
          <Link href="/" className="hover:text-emerald-200">
            Home
          </Link>
        </footer>
      </div>
    </div>
  );
}
