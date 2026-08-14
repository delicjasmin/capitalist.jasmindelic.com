import Link from "next/link";

export const metadata = {
  title: "Rules — Capitalist",
  description: "How to play Capitalist",
};

export default function RulesPage() {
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
          How to play
        </h1>
        <p className="mt-3 text-emerald-100/80">
          Capitalist is an original property-trading board game. These are the
          official house rules for this version.
        </p>

        <section className="mt-10 space-y-4 text-sm leading-relaxed text-emerald-100/90">
          <h2 className="text-lg font-semibold text-white">Setup</h2>
          <ul className="list-disc space-y-2 pl-5">
            <li>2–6 players join a game from the lobby.</li>
            <li>Everyone starts with $1,500.</li>
            <li>The host starts the game when ready.</li>
          </ul>

          <h2 className="pt-4 text-lg font-semibold text-white">Your turn</h2>
          <ol className="list-decimal space-y-2 pl-5">
            <li>Roll the dice and move your token.</li>
            <li>Resolve the space (rent, tax, card, buy, etc.).</li>
            <li>On an unowned property: buy it, start an auction, or pass.</li>
            <li>
              You may build, mortgage, sell buildings, or propose trades while
              it is your turn.
            </li>
            <li>End your turn when you are done.</li>
          </ol>
          <p>
            Rolling <strong>doubles</strong> gives you another roll. Three
            doubles in one turn sends you to the Audit Office.
          </p>

          <h2 className="pt-4 text-lg font-semibold text-white">
            Streets & sets
          </h2>
          <ul className="list-disc space-y-2 pl-5">
            <li>
              Owning every street in a color set doubles bare-street rent and
              unlocks building.
            </li>
            <li>
              Buildings must stay <strong>even</strong> across the set — build
              or sell one level on every street in the set at once.
            </li>
            <li>
              Houses and hotels come from a shared supply; they can run out.
            </li>
            <li>
              Mortgaged streets earn no rent. Unmortgage for mortgage value +
              10%.
            </li>
          </ul>

          <h2 className="pt-4 text-lg font-semibold text-white">Auctions</h2>
          <p>
            If you do not want to buy a property, you can start an auction. All
            players may bid; high bidder wins. Passing without starting an
            auction leaves the property unowned.
          </p>

          <h2 className="pt-4 text-lg font-semibold text-white">
            Freight & utilities
          </h2>
          <ul className="list-disc space-y-2 pl-5">
            <li>Freight lines: rent = $25 × lines owned.</li>
            <li>Utilities: rent = dice total × 4 (one) or × 10 (both).</li>
          </ul>

          <h2 className="pt-4 text-lg font-semibold text-white">
            Wildcard & Bailout Fund
          </h2>
          <p>
            Draw a card and follow its instructions. Audit release cards may be
            kept until you need them. Only the player who drew a card resolves
            it.
          </p>

          <h2 className="pt-4 text-lg font-semibold text-white">
            Taxes & bribes
          </h2>
          <p>
            Landing on a tax space opens a choice: pay the full amount, or
            attempt a bribe for <strong>half</strong>. About{" "}
            <strong>1 in 3</strong> bribes are caught — then you still pay the
            full tax and go straight to the Audit Office. Successful bribes (and
            honest tax) feed <strong>The Vault</strong>.
          </p>

          <h2 className="pt-4 text-lg font-semibold text-white">
            Bank loans
          </h2>
          <p>
            On your turn, borrow against your estate (unmortgaged properties and
            buildings) up to their collateral value (mortgage value of
            unmortgaged deeds plus half of building costs), capped at{" "}
            <strong>$500</strong>. You keep one loan balance — top up or repay
            any amount. Passing <strong>PAYDAY</strong> takes{" "}
            <strong>10%</strong> of the balance from your salary. No interest
            while you are in the Audit Office.
          </p>

          <h2 className="pt-4 text-lg font-semibold text-white">
            The Audit Office
          </h2>
          <ul className="list-disc space-y-2 pl-5">
            <li>
              Go to the Audit Office via <strong>Go to Audit!</strong>, certain
              cards, or three doubles.
            </li>
            <li>
              While there: pay $50, use an Audit release card, or roll doubles
              to leave.
            </li>
            <li>
              After three failed rolls you must pay or use a card before rolling
              again.
            </li>
          </ul>

          <h2 className="pt-4 text-lg font-semibold text-white">
            Debt & bankruptcy
          </h2>
          <p>
            If you owe money and cannot pay immediately, sell buildings and
            mortgage streets, then pay. If you still cannot pay and have nothing
            left to sell, declare bankruptcy. The last player standing wins.
          </p>

          <h2 className="pt-4 text-lg font-semibold text-white">The Vault</h2>
          <p>
            Tax payments feed the center pot. Landing on{" "}
            <strong>The Vault</strong>:
          </p>
          <ul className="list-disc space-y-2 pl-5">
            <li>20% chance — lose 10% of your cash to a thief.</li>
            <li>Otherwise — collect the entire pot.</li>
          </ul>

          <h2 className="pt-4 text-lg font-semibold text-white">
            Salary review
          </h2>
          <p>
            Landing on <strong>The Audit Office</strong> by dice (just visiting
            — not jail) opens a salary negotiation. Pick how hard to push, then
            roll 2d6 — higher asks need higher totals. Raises stack additively
            on the $200 base PAYDAY (max +50%). Cards that send you to audit
            skip this.
          </p>

          <h2 className="pt-4 text-lg font-semibold text-white">
            GO Grand Prix
          </h2>
          <p>
            Landing on <strong>PAYDAY</strong> — or drawing a card that sends
            you there — starts GO Grand Prix: everyone bets on red, blue, or
            green; a race runs; winners get 2× their wager.
          </p>

          <h2 className="pt-4 text-lg font-semibold text-white">Trades</h2>
          <p>
            Offer cash, streets (no buildings), and Audit release cards.
            Mortgaged streets may be traded — the receiver pays 10% interest to
            the bank.             The other player must accept, reject, or counter.
          </p>
        </section>

        <footer className="mt-12 border-t border-emerald-400/20 pt-6 text-xs text-emerald-300/50">
          <Link href="/terms" className="hover:text-emerald-200">
            Terms of use
          </Link>
          <span className="mx-2">·</span>
          <Link href="/attributions" className="hover:text-emerald-200">
            Attributions
          </Link>
          <span className="mx-2">·</span>
          Not affiliated with Hasbro or any trademarked property-trading board
          game.
        </footer>
      </div>
    </div>
  );
}
