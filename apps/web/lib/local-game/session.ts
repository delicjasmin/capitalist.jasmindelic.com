import { chooseAction } from "@repo/bot-ai";
import {
  applyAction,
  createInitialState,
  isGameFinished,
  resolveUnpayableDebtState,
} from "@repo/engine";
import { resolveStaleGoRace } from "@repo/engine/go-race";
import { MAX_PLAYERS, MIN_PLAYERS } from "@repo/shared";
import type { GameAction, GameState } from "@repo/types";
import { nextBotActorId } from "./actors";
import { clearLocalMatch, loadLocalMatch, saveLocalMatch } from "./idb";
import {
  LOCAL_MATCH_SCHEMA_VERSION,
  type LocalMatchSnapshot,
  type LocalSeat,
  type LocalSeatKind,
  seatKindById,
} from "./types";

const HOST_PLAYER_ID = "local:host";

const BOT_DISPLAY_NAMES = [
  "Magnate",
  "Heiress",
  "Tycoon",
  "Landlord",
  "Speculator",
] as const;

function takenNameSet(
  seats: LocalSeat[],
  exceptPlayerId?: string,
): Set<string> {
  const taken = new Set<string>();
  for (const seat of seats) {
    if (seat.playerId === exceptPlayerId) {
      continue;
    }
    const name = seat.name.trim().toLowerCase();
    if (name) {
      taken.add(name);
    }
  }
  return taken;
}

export function nextBotName(
  seats: LocalSeat[],
  exceptPlayerId?: string,
): string {
  const taken = takenNameSet(seats, exceptPlayerId);
  return (
    BOT_DISPLAY_NAMES.find((name) => !taken.has(name.toLowerCase())) ??
    BOT_DISPLAY_NAMES[0]!
  );
}

/** Base delay before a bot acts once animations have settled. */
export function botActionDelayMs(
  phase: GameState["phase"] | undefined,
  state?: GameState,
  actorId?: string,
): number {
  if (
    state?.pendingTrade &&
    actorId &&
    state.pendingTrade.toPlayerId === actorId
  ) {
    return 2800;
  }

  switch (phase) {
    case "card_decision":
      return 1600;
    case "buy_decision":
      return 1400;
    case "salary_negotiation":
      return 1200;
    case "tax_decision":
      return 1100;
    case "auction":
      return 900;
    case "jail_decision":
      return 1000;
    case "debt_decision":
      return 800;
    case "go_race_betting":
      return 700;
    case "turn_end":
      return 550;
    case "roll":
      return 750;
    default:
      return 900;
  }
}

function newMatchId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `local-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function defaultSeats(): LocalSeat[] {
  return [
    {
      playerId: HOST_PLAYER_ID,
      kind: "human",
      name: "Player 1",
      seat: 0,
    },
    {
      playerId: "bot:1",
      kind: "bot",
      name: BOT_DISPLAY_NAMES[0],
      seat: 1,
    },
  ];
}

function reconcileState(state: GameState): GameState {
  return resolveUnpayableDebtState(resolveStaleGoRace(state));
}

export function createDraftSnapshot(hostName = "Player 1"): LocalMatchSnapshot {
  const seats = defaultSeats();
  seats[0] = { ...seats[0]!, name: hostName };
  return {
    version: LOCAL_MATCH_SCHEMA_VERSION,
    matchId: newMatchId(),
    status: "WAITING",
    hostPlayerId: HOST_PLAYER_ID,
    seats,
    state: null,
    updatedAt: Date.now(),
  };
}

export async function hydrateLocalMatch(
  hostName = "Player 1",
): Promise<{ snapshot: LocalMatchSnapshot; reconcileChanged: boolean }> {
  const existing = await loadLocalMatch();
  if (!existing) {
    return {
      snapshot: createDraftSnapshot(hostName),
      reconcileChanged: false,
    };
  }
  if (!existing.state) {
    return { snapshot: existing, reconcileChanged: false };
  }

  const reconciled = reconcileState(existing.state);
  const status = isGameFinished(reconciled)
    ? "FINISHED"
    : existing.status === "WAITING"
      ? "WAITING"
      : reconciled.phase === "finished"
        ? "FINISHED"
        : "IN_PROGRESS";
  const reconcileChanged =
    reconciled !== existing.state || status !== existing.status;

  return {
    snapshot: reconcileChanged
      ? { ...existing, state: reconciled, status }
      : existing,
    reconcileChanged,
  };
}

function allocatePlayerId(kind: LocalSeatKind, seats: LocalSeat[]): string {
  if (kind === "human") {
    let index = 2;
    while (seats.some((seat) => seat.playerId === `local:p${index}`)) {
      index += 1;
    }
    return `local:p${index}`;
  }

  let index = 1;
  while (seats.some((seat) => seat.playerId === `bot:${index}`)) {
    index += 1;
  }
  return `bot:${index}`;
}

export function addLocalSeat(
  snapshot: LocalMatchSnapshot,
  kind: LocalSeatKind,
): LocalMatchSnapshot {
  if (snapshot.status !== "WAITING") {
    return snapshot;
  }
  if (snapshot.seats.length >= MAX_PLAYERS) {
    return snapshot;
  }

  const seat = snapshot.seats.length;
  const playerId = allocatePlayerId(kind, snapshot.seats);
  const name =
    kind === "bot" ? nextBotName(snapshot.seats) : `Player ${seat + 1}`;

  return {
    ...snapshot,
    seats: [...snapshot.seats, { playerId, kind, name, seat }],
    updatedAt: Date.now(),
  };
}

export function removeLocalSeat(
  snapshot: LocalMatchSnapshot,
  playerId: string,
): LocalMatchSnapshot {
  if (snapshot.status !== "WAITING") {
    return snapshot;
  }
  if (playerId === snapshot.hostPlayerId) {
    return snapshot;
  }
  if (snapshot.seats.length <= MIN_PLAYERS) {
    return snapshot;
  }

  const seats = snapshot.seats
    .filter((seat) => seat.playerId !== playerId)
    .map((seat, index) => ({ ...seat, seat: index }));

  return { ...snapshot, seats, updatedAt: Date.now() };
}

export function renameLocalSeat(
  snapshot: LocalMatchSnapshot,
  playerId: string,
  name: string,
): LocalMatchSnapshot {
  if (snapshot.status !== "WAITING") {
    return snapshot;
  }
  // Allow empty while typing; finalized on blur / start.
  const nextName = name.slice(0, 24);

  return {
    ...snapshot,
    seats: snapshot.seats.map((seat) =>
      seat.playerId === playerId ? { ...seat, name: nextName } : seat,
    ),
    updatedAt: Date.now(),
  };
}

function isPoolBotName(name: string): boolean {
  const lower = name.trim().toLowerCase();
  return BOT_DISPLAY_NAMES.some((entry) => entry.toLowerCase() === lower);
}

function isGenericSeatName(
  name: string,
  kind: LocalSeatKind,
  seat: number,
): boolean {
  const trimmed = name.trim();
  if (!trimmed) {
    return true;
  }
  if (kind === "bot") {
    return /^Bot\s+\d+$/i.test(trimmed) || isPoolBotName(trimmed);
  }
  return (
    trimmed === "You" ||
    /^Player\s+\d+$/i.test(trimmed) ||
    trimmed === `Player ${seat + 1}`
  );
}

export function defaultSeatName(
  kind: LocalSeatKind,
  seatIndex: number,
  seats: LocalSeat[] = [],
  exceptPlayerId?: string,
): string {
  return kind === "bot"
    ? nextBotName(seats, exceptPlayerId)
    : `Player ${seatIndex + 1}`;
}

export function finalizeSeatName(
  name: string,
  kind: LocalSeatKind,
  seatIndex: number,
  seats: LocalSeat[] = [],
  exceptPlayerId?: string,
): string {
  const trimmed = name.trim().slice(0, 24);
  return trimmed || defaultSeatName(kind, seatIndex, seats, exceptPlayerId);
}

export function setLocalSeatKind(
  snapshot: LocalMatchSnapshot,
  playerId: string,
  kind: LocalSeatKind,
): LocalMatchSnapshot {
  if (snapshot.status !== "WAITING") {
    return snapshot;
  }

  return {
    ...snapshot,
    seats: snapshot.seats.map((seat) => {
      if (seat.playerId !== playerId) {
        return seat;
      }
      if (seat.kind === kind) {
        return seat;
      }
      const name = isGenericSeatName(seat.name, seat.kind, seat.seat)
        ? defaultSeatName(kind, seat.seat, snapshot.seats, seat.playerId)
        : seat.name;
      return { ...seat, kind, name };
    }),
    updatedAt: Date.now(),
  };
}

export function finalizeLocalSeatNames(
  snapshot: LocalMatchSnapshot,
): LocalMatchSnapshot {
  const seats: LocalSeat[] = [];
  for (const [index, seat] of snapshot.seats.entries()) {
    const others = [...seats, ...snapshot.seats.slice(index + 1)];
    seats.push({
      ...seat,
      name: finalizeSeatName(
        seat.name,
        seat.kind,
        seat.seat,
        others,
        seat.playerId,
      ),
    });
  }
  return {
    ...snapshot,
    seats,
    updatedAt: Date.now(),
  };
}

export function canStartLocalMatch(snapshot: LocalMatchSnapshot): boolean {
  return (
    snapshot.status === "WAITING" &&
    snapshot.seats.length >= MIN_PLAYERS &&
    snapshot.seats.length <= MAX_PLAYERS &&
    snapshot.seats.some((seat) => seat.playerId !== snapshot.hostPlayerId)
  );
}

export function startLocalMatch(
  snapshot: LocalMatchSnapshot,
): LocalMatchSnapshot {
  const finalized = finalizeLocalSeatNames(snapshot);
  if (!canStartLocalMatch(finalized)) {
    throw new Error("Need 2–6 players to start");
  }

  const playerIds = finalized.seats.map((seat) => seat.playerId);
  const state = createInitialState(playerIds);

  return {
    ...finalized,
    status: "IN_PROGRESS",
    state,
    updatedAt: Date.now(),
  };
}

export function applyLocalAction(
  snapshot: LocalMatchSnapshot,
  action: GameAction,
  actorId: string,
): { ok: true; snapshot: LocalMatchSnapshot } | { ok: false; reason: string } {
  if (!snapshot.state || snapshot.status === "WAITING") {
    return { ok: false, reason: "Game has not started" };
  }

  if (snapshot.status === "FINISHED") {
    return { ok: false, reason: "Game is over" };
  }

  const result = applyAction(snapshot.state, action, actorId);
  if (!result.ok) {
    return { ok: false, reason: result.reason };
  }

  const state = reconcileState(result.state);
  const finished = isGameFinished(state);

  return {
    ok: true,
    snapshot: {
      ...snapshot,
      state,
      status: finished ? "FINISHED" : "IN_PROGRESS",
      updatedAt: Date.now(),
    },
  };
}

export async function persistSnapshot(
  snapshot: LocalMatchSnapshot,
): Promise<void> {
  await saveLocalMatch(snapshot);
}

export async function abandonLocalMatch(): Promise<void> {
  await clearLocalMatch();
}

export function pickBotAction(
  state: GameState,
  actorId: string,
): GameAction | null {
  return chooseAction(state, actorId);
}

export function shouldRunBotTurn(
  snapshot: LocalMatchSnapshot,
  isLeader: boolean,
): string | null {
  if (!isLeader || !snapshot.state || snapshot.status !== "IN_PROGRESS") {
    return null;
  }
  const kinds = seatKindById(snapshot.seats);
  return nextBotActorId(snapshot.state, kinds);
}

export function localLobbyPlayers(snapshot: LocalMatchSnapshot) {
  return snapshot.seats.map((seat) => ({
    id: seat.playerId,
    userId: seat.playerId,
    seat: seat.seat,
    isReady: true,
    user: {
      id: seat.playerId,
      name: seat.name,
      image: null as string | null,
    },
    kind: seat.kind,
  }));
}
