import { canMortgage, canSellHouse } from "@repo/engine/buildings";
import { getDebtActor } from "@repo/engine/debt";
import { getPlayerProperties } from "@repo/engine/properties";
import type { GameState } from "@repo/types";

/** Space ids the debtor can tap to raise cash (sell buildings / mortgage). */
export function debtActionHintSpaceIds(
  state: GameState,
  sessionUserId: string,
): Set<string> {
  if (state.phase !== "debt_decision") {
    return new Set();
  }
  if (getDebtActor(state) !== sessionUserId) {
    return new Set();
  }

  const debt = state.pendingDebtQueue[0];
  const cash =
    state.players.find((player) => player.playerId === sessionUserId)?.cash ??
    0;
  if (!debt || cash >= debt.amount) {
    return new Set();
  }

  const ids = new Set<string>();
  for (const space of getPlayerProperties(state, sessionUserId)) {
    if (canSellHouse(state, sessionUserId, space) || canMortgage(state, sessionUserId, space)) {
      ids.add(space.id);
    }
  }
  return ids;
}
