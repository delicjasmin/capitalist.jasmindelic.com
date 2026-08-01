# Capitalist

A multiplayer property-trading board game for the web. Buy streets, collect rent, trade with rivals, and drive them into bankruptcy.

**Capitalist** is an original game with its own board, cards, and house rules. It is not affiliated with Hasbro or any other property-trading board game.

## Quick start

```bash
pnpm install
pnpm db:migrate   # after setting DATABASE_URL in packages/database/.env
pnpm redis:up     # optional local Redis — set REDIS_URL=redis://127.0.0.1:6380 in web + api .env
pnpm dev          # web on :3000, API on :3001
```

Copy each `.env.example` to `.env` in `apps/web`, `apps/api`, and `packages/database`. Prefer local Redis for development; do not point `pnpm dev` at the production Upstash instance.

## Game rules

Full player-facing rules: **[capitalist.app/rules](http://localhost:3000/rules)** (or `/rules` when running locally).

### Setup

- 2–6 players, each starting with **$1,500**.
- Roll dice to move; highest roll goes first (host starts the game from the lobby).

### Turn flow

1. **Roll** (unless in the Audit Office — see Jail).
2. Move and resolve the space you land on.
3. Buy property, start an auction, or pass.
4. Manage buildings, mortgage, or propose trades during your turn.
5. **End turn** when finished.

Roll **doubles** for an extra turn. Three doubles in a row sends you to the Audit Office.

### Properties

- Unowned streets, freight lines, and utilities can be bought at list price.
- Owning every street in a **color set** doubles base rent and lets you build.
- **Buildings** must stay even across the set — one action adds or removes one level on **every** street in the set.
- Houses and hotels draw from a limited bank supply.
- **Mortgaged** properties collect no rent. Unmortgaging costs principal + 10% interest.

### Auctions

When you decline to buy, you may **start an auction** so all players can bid. Passing without an auction leaves the property unowned.

### Rent

- **Streets** — rent rises with buildings; full-set ownership doubles bare-street rent.
- **Freight lines** — rent doubles with each line owned (1→$25, 2→$50, 3→$100, 4→$200).
- **Utilities** — dice total × 4 (one utility) or × 10 (both).

### Cards

- **Wildcard** and **Bailout Fund** decks — follow the card text. Some cards are kept until used (Audit release cards).
- Card effects apply only to the player who drew the card.

### Jail — The Audit Office

- Land on **Go to Audit!**, draw certain cards, or roll three doubles → sent to the Audit Office.
- While audited: pay **$50**, use an Audit release card, or try to roll doubles.
- After **three failed rolls**, you must pay the fine or use a card before rolling again.
- No rent is collected on streets you own while you are in the Audit Office.

### Debt & bankruptcy

If you cannot pay rent, taxes, or fines:

1. Enter **debt resolution** — sell buildings, mortgage streets, then pay.
2. If you still cannot pay and have no assets left to sell, **declare bankruptcy** (or the game resolves it when you attempt to pay).

Bankrupt players leave the game. Last solvent player wins.

### Taxes & bribes

Landing on a tax space: pay in full, or bribe for **half**. About **1 in 3** bribes fail — you pay the **full tax** and go to the **Audit Office**. Tax (and successful bribes) feed **The Vault**.

### Bank loans

On your turn you may borrow against your estate (unmortgaged deeds + buildings), up to **$500** ceiling — one shared balance you can top up or partially repay (any dollar amount). Passing **PAYDAY** garnishes **10%** of the balance from your salary (not while in the Audit Office).

### The Vault (center pot)

Board **tax** payments feed **The Vault**. Landing there:

- **20% chance** — a thief steals **10%** of your cash (gone forever).
- **Otherwise** — you collect the entire pot.

### PAYDAY & GO Grand Prix

Landing on **PAYDAY** does not pay a flat salary by itself for the race — you collect salary when you **pass** PAYDAY. Base salary is **$200**; raises from Audit Office salary reviews stack additively up to **+50%**.

Landing on **PAYDAY** (or a card that sends you there) also starts **GO Grand Prix**:

- All players may bet on red, blue, or green for ~15 seconds.
- A short race runs; winners get 2× their wager.

### Salary review (Audit Office)

Landing on **The Audit Office** by dice (just visiting) opens a salary negotiation. Pick a risk tier, roll 2d6 (higher ask → higher total needed). Cards / jail sends skip this.

### Trades

During your turn you may offer trades: cash, streets (no buildings), and Audit release cards. Mortgaged streets can be traded; the recipient pays 10% interest to the bank. Both sides must confirm.

## Production notes

- Set `NODE_ENV=production` in production builds.
- Do **not** set `ALLOW_GAME_DEBUG=true` or `NEXT_PUBLIC_ALLOW_GAME_DEBUG=true` in production (debug teleport is disabled by default in production).
- Multi-instance API: keep `REDIS_URL` set and leave `REDIS_SOCKET_ADAPTER` enabled (default). Use ALB sticky sessions for Socket.IO handshakes; the Redis adapter is still required for cross-instance room fanout. Point load-balancer health checks at `GET /health` (liveness only — does not wait on Redis).
- Connection budget: ~3 TCP Redis clients per API process (command + pub/sub) plus web session clients.

## Legal

- [Terms of use](/terms)
- [Rules](/rules)
- [Attributions](/attributions) — third-party sound credits (also in [`ATTRIBUTIONS.md`](./ATTRIBUTIONS.md))
