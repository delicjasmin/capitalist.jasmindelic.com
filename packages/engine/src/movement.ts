import { AUDIT_OFFICE_INDEX, BOARD_SIZE } from "@repo/shared";
import type { GameState } from "@repo/types";
import { getPlayerPaydaySalary } from "./salary";
import { cloneState, updatePlayer } from "./state";

export function rollDice(): [number, number] {
  const die1 = Math.floor(Math.random() * 6) + 1;
  const die2 = Math.floor(Math.random() * 6) + 1;
  return [die1, die2];
}

export function movePlayer(
  state: GameState,
  playerId: string,
  steps: number,
): GameState {
  const player = state.players.find((entry) => entry.playerId === playerId);

  if (!player) {
    throw new Error(`Player not found: ${playerId}`);
  }

  const startPosition = player.position;
  const rawTarget = startPosition + steps;
  const passedGo = rawTarget >= BOARD_SIZE && startPosition !== 0;
  const nextPosition = rawTarget % BOARD_SIZE;

  let next = updatePlayer(state, playerId, { position: nextPosition });

  if (passedGo) {
    const updated = next.players.find((entry) => entry.playerId === playerId);
    if (updated) {
      const salary = getPlayerPaydaySalary(next, playerId);
      next = updatePlayer(next, playerId, { cash: updated.cash + salary });
    }
  }

  return next;
}

export function sendPlayerToJail(
  state: GameState,
  playerId: string,
): GameState {
  return updatePlayer(state, playerId, { position: AUDIT_OFFICE_INDEX });
}

export function setLastDiceRoll(
  state: GameState,
  dice: [number, number],
): GameState {
  const next = cloneState(state);
  next.lastDiceRoll = dice;
  return next;
}
