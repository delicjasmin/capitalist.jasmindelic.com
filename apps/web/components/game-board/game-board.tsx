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

function CapitalistWordmark() {
  return (
    <div className="flex flex-col items-center gap-0.5">
      <div
        className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-ink bg-gold sm:h-11 sm:w-11"
        style={{ boxShadow: "2px 2px 0 rgba(28,26,36,0.9)" }}
      >
        <span
          className="font-display font-black text-ink"
          style={{ fontSize: "clamp(0.8rem, 2.2vw, 1.3rem)" }}
        >
          $
        </span>
      </div>
      <p
        className="font-display font-black tracking-[0.12em] text-ink uppercase"
        style={{ fontSize: "clamp(0.6rem, 1.6vw, 1rem)" }}
      >
        Capitalist
      </p>
    </div>
  );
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
    <div className="mx-auto w-full max-w-6xl">
      <div
        className="grid aspect-square w-full grid-cols-11 grid-rows-11 gap-px rounded-2xl border-4 border-ink bg-ink p-1 shadow-hard"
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
                freeParkingPot={state.freeParkingPot}
              />
            </div>
          );
        })}

        {/* Board center */}
        <div
          className="bg-dot-grid col-start-2 col-end-11 row-start-2 row-end-11 flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-ink bg-paper-dim p-3 text-center sm:gap-4 sm:p-4"
        >
          <CapitalistWordmark />

          <p
            className="font-medium text-ink-soft"
            style={{ fontSize: "clamp(0.4rem, 1vw, 0.6rem)" }}
          >
            Turn {state.turnNumber}
            {currentTurnName ? ` · ${currentTurnName}` : ""}
          </p>

          {/* Dice area */}
          <div className="w-full max-w-[160px] rounded-xl border-2 border-ink bg-white px-3 py-2 shadow-hard-sm sm:px-4 sm:py-3">
            <p
              className="mb-1.5 font-semibold tracking-widest text-ink-soft uppercase"
              style={{ fontSize: "clamp(0.3rem, 0.75vw, 0.45rem)" }}
            >
              Dice
            </p>
            <DiceDisplay roll={lastDiceRoll} rolling={diceRolling} />
          </div>

          {/* Vault jackpot — always visible */}
          <div className="w-full max-w-[160px] rounded-xl border-2 border-ink bg-violet/15 px-3 py-2 shadow-hard-sm">
            <p
              className="font-semibold tracking-widest text-violet uppercase"
              style={{ fontSize: "clamp(0.28rem, 0.7vw, 0.42rem)" }}
            >
              The Vault
            </p>
            <p
              className="font-display font-black text-ink"
              style={{ fontSize: "clamp(0.9rem, 2.5vw, 1.6rem)" }}
            >
              ${state.freeParkingPot.toLocaleString()}
            </p>
          </div>

          {/* Player chips */}
          <div className="flex flex-wrap justify-center gap-1.5">
            {state.players.map((player) => {
              const name = playerNames.get(player.playerId) ?? "?";
              const color = getPlayerColor(player.seat);
              const isCurrent = player.playerId === currentTurnPlayerId;

              return (
                <div
                  key={player.playerId}
                  className={`flex items-center gap-1 rounded-full border-2 px-2 py-0.5 transition-all ${
                    player.bankrupt ? "line-through opacity-30" : ""
                  }`}
                  style={{
                    background: isCurrent ? "#ffffff" : "rgba(255,255,255,0.6)",
                    borderColor: isCurrent ? color : "rgba(28,26,36,0.25)",
                    boxShadow: isCurrent ? `2px 2px 0 ${color}` : "none",
                  }}
                >
                  <span
                    className="h-2 w-2 rounded-full ring-1 ring-ink/30"
                    style={{ backgroundColor: color }}
                  />
                  <span
                    className="max-w-20 truncate text-ink"
                    style={{ fontSize: "clamp(0.38rem, 0.9vw, 0.6rem)" }}
                  >
                    {name}
                  </span>
                  <span
                    className="font-semibold text-ink-soft"
                    style={{ fontSize: "clamp(0.35rem, 0.85vw, 0.55rem)" }}
                  >
                    ${player.cash}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
