import { BOARD_SPACES } from "@repo/shared";
import type { GameState } from "@repo/types";
import { BoardTile } from "./board-tile";
import { getPlayerColor, getSpaceGridPosition } from "./board-layout";
import { DiceDisplay } from "./dice-display";

interface GameBoardProps {
  state: GameState;
  playerNames: Map<string, string>;
  playerSeats: Map<string, number>;
  currentTurnPlayerId: string | null;
  pendingSpaceId: string | null;
  lastDiceRoll: [number, number] | null;
  diceRolling?: boolean;
  currentTurnName?: string | null;
}

export function GameBoard({
  state,
  playerNames,
  playerSeats,
  currentTurnPlayerId,
  pendingSpaceId,
  lastDiceRoll,
  diceRolling,
  currentTurnName,
}: GameBoardProps) {
  const ownerColors = new Map<string, string>();

  for (const [spaceId, ownerId] of Object.entries(state.ownership)) {
    const seat = playerSeats.get(ownerId) ?? 0;
    ownerColors.set(spaceId, getPlayerColor(seat));
  }

  return (
    <div className="mx-auto w-full max-w-3xl">
      <div
        className="grid aspect-square w-full grid-cols-11 grid-rows-11 gap-px rounded-xl border-4 border-emerald-950/80 bg-emerald-950/80 p-px shadow-2xl shadow-black/40"
        role="img"
        aria-label="Game board"
      >
        {BOARD_SPACES.map((space) => {
          const { col, row, orientation } = getSpaceGridPosition(space.index);
          const occupants = state.players
            .filter(
              (player) => player.position === space.index && !player.bankrupt,
            )
            .map((player) => ({
              playerId: player.playerId,
              seat: player.seat,
              name: playerNames.get(player.playerId) ?? "Player",
              color: getPlayerColor(player.seat),
            }));

          return (
            <div
              key={space.id}
              style={{
                gridColumn: col + 1,
                gridRow: row + 1,
              }}
              className="min-h-0 min-w-0"
            >
              <BoardTile
                space={space}
                orientation={orientation}
                ownerColor={ownerColors.get(space.id) ?? null}
                buildingLevel={state.buildings[space.id] ?? 0}
                mortgaged={!!state.mortgaged[space.id]}
                occupants={occupants}
                highlighted={occupants.some(
                  (o) => o.playerId === currentTurnPlayerId,
                )}
                pending={pendingSpaceId === space.id}
              />
            </div>
          );
        })}

        <div className="col-start-2 col-end-11 row-start-2 row-end-11 flex flex-col items-center justify-center gap-4 rounded-lg bg-linear-to-br from-emerald-800 via-emerald-900 to-emerald-950 p-4 text-center">
          <div>
            <p className="text-xs font-semibold tracking-[0.35em] text-emerald-300/70 uppercase">
              Capitalist
            </p>
            <h2 className="mt-1 text-lg font-bold text-white sm:text-xl">
              Turn {state.turnNumber}
            </h2>
            {currentTurnName ? (
              <p className="mt-1 text-sm text-emerald-100/80">
                {currentTurnName}&apos;s turn
              </p>
            ) : null}
          </div>

          <div className="rounded-xl border border-emerald-400/20 bg-emerald-950/50 px-5 py-4">
            <p className="mb-2 text-xs tracking-wider text-emerald-300/60 uppercase">
              Last roll
            </p>
            <DiceDisplay roll={lastDiceRoll} rolling={diceRolling} />
          </div>

          {state.freeParkingPot > 0 ? (
            <div className="rounded-xl border border-amber-400/30 bg-amber-950/40 px-5 py-3">
              <p className="text-xs tracking-wider text-amber-200/70 uppercase">
                Free Parking jackpot
              </p>
              <p className="mt-1 text-2xl font-bold text-amber-100">
                ${state.freeParkingPot}
              </p>
            </div>
          ) : null}

          <div className="flex flex-wrap justify-center gap-3">
            {state.players.map((player) => {
              const name = playerNames.get(player.playerId) ?? "?";
              const color = getPlayerColor(player.seat);
              const isCurrent = player.playerId === currentTurnPlayerId;

              return (
                <div
                  key={player.playerId}
                  className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs ${
                    isCurrent
                      ? "bg-white/15 ring-1 ring-white/30"
                      : "bg-black/20"
                  } ${player.bankrupt ? "line-through opacity-40" : ""}`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full ring-1 ring-white/40"
                    style={{ backgroundColor: color }}
                  />
                  <span className="max-w-20 truncate text-emerald-50">
                    {name}
                  </span>
                  <span className="text-emerald-200/60">${player.cash}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
