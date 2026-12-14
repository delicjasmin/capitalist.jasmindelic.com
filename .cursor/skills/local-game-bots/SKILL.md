---
name: local-game-bots
description: >-
  Conventions for Capitalist local private game (hotseat + bots): browser
  IndexedDB persistence, tab leader lock, bot-ai policy package, and keeping
  applyAction bot-agnostic. Use when working on /local, LocalGameSession,
  useLocalGame, @repo/bot-ai, listLegalActions, or local vs online game transport.
---

# Local game + bots

## Boundaries

- **Online** games use Nest + Redis + Prisma via `performGameAction`.
- **Local** games (`/local`) run `@repo/engine` `createInitialState` / `applyAction` in the browser only.
- Never persist local games to Prisma or Redis.
- Never put `if (bot)` branches inside `applyAction` — bots call the same actions as humans.

## Persistence

- Single IndexedDB overwrite (`apps/web/lib/local-game/idb.ts`), schema version on snapshot.
- Save after every successful local action.
- Clearing site data wipes the game; document that in UI copy.

## Multi-tab

- Reuse `useGameTabLeader(matchId)` with the local snapshot `matchId`.
- Only the leader tab dispatches, runs bots, and writes IndexedDB.
- Non-leaders see the same takeover UI as online.

## Bot AI

- Package: `@repo/bot-ai` → `chooseAction(state, actorId, rng)` (scripted race bets + trade heuristics).
- Legal moves come from `@repo/engine` `listLegalActions` / `getRequiredActorIds`.
- Driver: `apps/web/hooks/use-local-game.ts` uses phase-aware delays and waits for `isAnimating`.
- GO race timers: leader reconciles via `resolveStaleGoRace` on an interval.

## Hotseat

- Seats are `human` | `bot` with stable ids (`local:host`, `local:pN`, `bot:N`).
- `getControlUserId` switches the UI `sessionUserId` to the human who must act next.
- Show a pass-the-device banner when multiple humans are in the game.

## Key paths

- Engine helpers: `packages/engine/src/legal-actions.ts`
- Bot policy: `packages/bot-ai/src/choose-action.ts`
- Session: `apps/web/lib/local-game/`
- UI: `apps/web/components/local-game-room.tsx`, `apps/web/app/local/page.tsx`
